import * as vscode from 'vscode';
import { getEditorHtml } from './webviewHtml';
import type { FieldDef, WebviewToHost } from './protocol';

const EMPTY_FEATURE_COLLECTION = '{\n  "type": "FeatureCollection",\n  "features": []\n}\n';

/** Deep structural equality. Object key order is ignored; array order is not. */
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => deepEqual(v, b[i]))
    );
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const keys = Object.keys(ao);
  return (
    keys.length === Object.keys(bo).length &&
    keys.every((k) => Object.prototype.hasOwnProperty.call(bo, k) && deepEqual(ao[k], bo[k]))
  );
}

/** Same GeoJSON content, ignoring formatting (indentation, key order, line endings). */
function sameGeojsonContent(a: string, b: string): boolean {
  try {
    return deepEqual(JSON.parse(a), JSON.parse(b));
  } catch {
    return false; // one side isn't valid JSON — treat it as a real change
  }
}

/**
 * Adopt the document's line endings and trailing-newline convention, so writing
 * webview output (always LF, no final newline) doesn't churn every line of the
 * file just because it happens to be CRLF.
 */
function matchDocumentFormatting(document: vscode.TextDocument, text: string): string {
  const eol = document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n';
  const out = text.replace(/\r\n/g, '\n').replace(/\n/g, eol);
  const current = document.getText();
  if (current === '') {
    return out; // brand-new file: nothing to match, keep the seed as-is
  }
  const body = out.replace(/(\r?\n)+$/, '');
  return /\r?\n$/.test(current) ? body + eol : body;
}

/**
 * Custom text editor that opens .geojson files as an interactive map.
 * The underlying file stays a normal TextDocument, so dirty state, undo/redo,
 * save, and diffs all work through VSCode as usual.
 */
export class GeojsonEditorProvider implements vscode.CustomTextEditorProvider {
  public static readonly viewType = 'geojson-edit.editor';

  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    const provider = new GeojsonEditorProvider(context);
    return vscode.window.registerCustomEditorProvider(
      GeojsonEditorProvider.viewType,
      provider,
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      }
    );
  }

  constructor(private readonly context: vscode.ExtensionContext) {}

  public async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.context.extensionUri, 'out', 'webview'),
        vscode.Uri.joinPath(this.context.extensionUri, 'media'),
      ],
    };
    webviewPanel.webview.html = getEditorHtml(webviewPanel.webview, this.context.extensionUri);

    // Seed a brand-new (empty) file with an empty FeatureCollection.
    if (document.getText().trim() === '') {
      await this.replaceDocument(document, EMPTY_FEATURE_COLLECTION);
    }

    // Guards against re-posting a document change that the webview itself caused.
    let applyingWebviewEdit = false;

    const postDoc = (type: 'init' | 'update'): void => {
      void webviewPanel.webview.postMessage({ type, text: document.getText() });
    };

    const postFields = (): void => {
      void webviewPanel.webview.postMessage({ type: 'fields', fields: this.readFields(document.uri) });
    };

    // Push external / undo-redo document changes back to the webview.
    const changeSub = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() !== document.uri.toString()) {
        return;
      }
      if (applyingWebviewEdit) {
        return; // our own edit; the webview is already in sync
      }
      postDoc('update');
    });

    // Push field-definition changes from settings.json.
    const configSub = vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('geojson-edit.fields', document.uri)) {
        postFields();
      }
    });

    const messageSub = webviewPanel.webview.onDidReceiveMessage(async (msg: WebviewToHost) => {
      switch (msg.type) {
        case 'ready':
          postDoc('init');
          postFields();
          return;
        case 'edit':
          applyingWebviewEdit = true;
          try {
            await this.replaceDocument(document, msg.text);
          } finally {
            applyingWebviewEdit = false;
          }
          return;
        case 'openFieldSettings':
          void vscode.commands.executeCommand(
            'workbench.action.openSettings',
            'geojson-edit.fields'
          );
          return;
      }
    });

    webviewPanel.onDidDispose(() => {
      changeSub.dispose();
      configSub.dispose();
      messageSub.dispose();
    });
  }

  /** Read field definitions from workspace settings, scoped to the document. */
  private readFields(resource: vscode.Uri): FieldDef[] {
    const raw = vscode.workspace
      .getConfiguration('geojson-edit', resource)
      .get<FieldDef[]>('fields', []);
    // Keep only well-formed entries so a bad setting can't break the webview.
    return (Array.isArray(raw) ? raw : []).filter(
      (f): f is FieldDef =>
        !!f &&
        typeof f.key === 'string' &&
        ['string', 'number', 'boolean', 'enum', 'color'].includes(f.type)
    );
  }

  /**
   * Replace the whole document via a WorkspaceEdit so undo/redo and dirty state
   * work. The webview always sends a freshly re-serialized document, so its text
   * differs from the file even when nothing changed (key order, indentation,
   * CRLF). Writing that would mark the file dirty for no reason, so skip any
   * edit whose content is equal to what the document already holds.
   */
  private async replaceDocument(document: vscode.TextDocument, text: string): Promise<void> {
    const next = matchDocumentFormatting(document, text);
    const current = document.getText();
    if (current === next || sameGeojsonContent(current, next)) {
      return;
    }
    const edit = new vscode.WorkspaceEdit();
    const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(current.length));
    edit.replace(document.uri, fullRange, next);
    await vscode.workspace.applyEdit(edit);
  }
}
