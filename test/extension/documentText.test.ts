import { describe, expect, it } from 'vitest';
import {
  deepEqual,
  matchDocumentFormatting,
  sameGeojsonContent,
} from '../../src/extension/documentText';
import { sampleCrlf, sampleLf } from '../helpers/sample';

describe('deepEqual', () => {
  it('ignores object key order', () => {
    expect(deepEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
  });

  it('respects array order', () => {
    expect(deepEqual([1, 2], [2, 1])).toBe(false);
  });

  it('separates a missing key from an undefined value', () => {
    expect(deepEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false);
  });

  it('does not confuse an array with an object', () => {
    expect(deepEqual([], {})).toBe(false);
  });

  it('compares nested structures', () => {
    expect(deepEqual({ a: [{ b: 1 }] }, { a: [{ b: 1 }] })).toBe(true);
    expect(deepEqual({ a: [{ b: 1 }] }, { a: [{ b: 2 }] })).toBe(false);
  });

  it('treats null as distinct from an object', () => {
    expect(deepEqual(null, {})).toBe(false);
    expect(deepEqual(null, null)).toBe(true);
  });
});

describe('sameGeojsonContent', () => {
  it('ignores indentation and key order', () => {
    const a = '{"type":"Feature","geometry":null,"properties":{"n":1}}';
    const b = '{\n  "properties": { "n": 1 },\n  "geometry": null,\n  "type": "Feature"\n}';
    expect(sameGeojsonContent(a, b)).toBe(true);
  });

  it('detects a changed coordinate', () => {
    expect(sameGeojsonContent('{"c":[1,2]}', '{"c":[1,3]}')).toBe(false);
  });

  it('treats invalid JSON as a change, so valid output overwrites it', () => {
    expect(sameGeojsonContent('{ "type": ', '{"type":"FeatureCollection"}')).toBe(false);
    expect(sameGeojsonContent('', '{}')).toBe(false);
  });
});

describe('matchDocumentFormatting', () => {
  it('converts LF output to CRLF for a CRLF document', () => {
    const out = matchDocumentFormatting('\r\n', 'x\r\ny', '{\n  "a": 1\n}');
    expect(out).toBe('{\r\n  "a": 1\r\n}');
  });

  it('leaves an LF document alone', () => {
    expect(matchDocumentFormatting('\n', 'x\ny', '{\n  "a": 1\n}')).toBe('{\n  "a": 1\n}');
  });

  it('adds a final newline when the document has one', () => {
    expect(matchDocumentFormatting('\n', 'x\n', '{}')).toBe('{}\n');
  });

  it('drops a final newline when the document has none', () => {
    expect(matchDocumentFormatting('\n', 'x', '{}\n')).toBe('{}');
  });

  it('keeps the seed as-is for an empty document', () => {
    expect(matchDocumentFormatting('\n', '', '{}\n')).toBe('{}\n');
  });
});

describe('the real sample file', () => {
  // What the webview sends back: LF, no final newline, ol's key order.
  function asWebviewOutput(original: string): string {
    const parsed = JSON.parse(original);
    parsed.features = parsed.features.map(
      (f: { type: string; geometry: unknown; properties: unknown }) => ({
        type: f.type,
        geometry: f.geometry,
        properties: f.properties,
      })
    );
    return JSON.stringify(parsed, null, 2);
  }

  // Regression for #17: a round-trip that changed nothing must not be written.
  it.each([
    ['CRLF', sampleCrlf, '\r\n' as const],
    ['LF', sampleLf, '\n' as const],
  ])('recognises a no-op round-trip of the %s sample', (_name, original, eol) => {
    const roundTripped = asWebviewOutput(original);
    expect(roundTripped).not.toBe(original);

    const next = matchDocumentFormatting(eol, original, roundTripped);
    expect(sameGeojsonContent(original, next)).toBe(true);
  });

  it('rewrites the CRLF sample without converting its line endings', () => {
    const next = matchDocumentFormatting('\r\n', sampleCrlf, asWebviewOutput(sampleCrlf));
    expect(next).toContain('\r\n');
    expect(/[^\r]\n/.test(next)).toBe(false);
  });
});
