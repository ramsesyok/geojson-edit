// Deciding whether webview output is worth writing to the document.
// Kept free of the `vscode` API so it can be tested directly.

/** Deep structural equality. Object key order is ignored; array order is not. */
export function deepEqual(a: unknown, b: unknown): boolean {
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
export function sameGeojsonContent(a: string, b: string): boolean {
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
export function matchDocumentFormatting(eol: '\n' | '\r\n', current: string, text: string): string {
  const out = text.replace(/\r\n/g, '\n').replace(/\n/g, eol);
  if (current === '') {
    return out; // brand-new file: nothing to match, keep the seed as-is
  }
  const body = out.replace(/(\r?\n)+$/, '');
  return /\r?\n$/.test(current) ? body + eol : body;
}
