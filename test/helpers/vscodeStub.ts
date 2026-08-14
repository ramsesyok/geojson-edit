// Minimal stand-in for the `vscode` module, aliased in vitest.config.ts.
// Only the surface the extension host actually touches is implemented.

export enum EndOfLine {
  LF = 1,
  CRLF = 2,
}

export class Range {
  constructor(
    readonly start: number,
    readonly end: number
  ) {}
}

export class WorkspaceEdit {
  text: string | undefined;
  replace(_uri: unknown, _range: Range, text: string): void {
    this.text = text;
  }
}

/** Text of every edit that reached applyEdit, newest last. */
export const appliedEdits: string[] = [];

export const workspace = {
  applyEdit: async (edit: WorkspaceEdit): Promise<boolean> => {
    if (edit.text !== undefined) {
      appliedEdits.push(edit.text);
    }
    return true;
  },
  getConfiguration: () => ({ get: <T>(_key: string, fallback: T): T => fallback }),
  onDidChangeTextDocument: () => ({ dispose(): void {} }),
  onDidChangeConfiguration: () => ({ dispose(): void {} }),
};

export const window = {
  registerCustomEditorProvider: () => ({ dispose(): void {} }),
};

export const commands = { executeCommand: (): void => {} };

export const Uri = { joinPath: (...parts: unknown[]) => ({ parts }) };

/** A TextDocument with just the fields replaceDocument reads. */
export function fakeDocument(text: string): {
  getText: () => string;
  eol: EndOfLine;
  uri: unknown;
  positionAt: (n: number) => number;
} {
  return {
    getText: () => text,
    eol: text.includes('\r\n') ? EndOfLine.CRLF : EndOfLine.LF,
    uri: { path: '/test.geojson' },
    positionAt: (n: number) => n,
  };
}
