import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GeojsonEditorProvider } from '../../src/extension/geojsonEditorProvider';
import { appliedEdits, fakeDocument } from '../helpers/vscodeStub';

const SAMPLE = resolve(__dirname, '../../samples/sample.geojson');

/** replaceDocument is private; the public entry needs a whole webview panel. */
function write(document: ReturnType<typeof fakeDocument>, text: string): Promise<void> {
  const provider = new GeojsonEditorProvider({ extensionUri: {} } as never);
  return (
    provider as unknown as {
      replaceDocument(d: unknown, t: string): Promise<void>;
    }
  ).replaceDocument(document, text);
}

describe('replaceDocument', () => {
  beforeEach(() => {
    appliedEdits.length = 0;
  });

  // Regression for #17.
  it('does not write a no-op round-trip of the real sample', async () => {
    const original = readFileSync(SAMPLE, 'utf8');
    await write(fakeDocument(original), JSON.stringify(JSON.parse(original), null, 2));
    expect(appliedEdits).toEqual([]);
  });

  it('does not write when only the key order differs', async () => {
    const doc = fakeDocument('{\n  "properties": null,\n  "type": "Feature"\n}');
    await write(doc, '{"type":"Feature","properties":null}');
    expect(appliedEdits).toEqual([]);
  });

  it('writes a real edit, preserving CRLF and the final newline', async () => {
    const original = readFileSync(SAMPLE, 'utf8');
    const changed = JSON.parse(original);
    changed.features[0].geometry.coordinates[0] += 1;

    await write(fakeDocument(original), JSON.stringify(changed, null, 2));

    expect(appliedEdits).toHaveLength(1);
    const written = appliedEdits[0];
    expect(written.includes('\r\n')).toBe(true);
    expect(/[^\r]\n/.test(written)).toBe(false); // no bare LF slipped through
    expect(/\r?\n$/.test(written)).toBe(/\r?\n$/.test(original));
    expect(JSON.parse(written).features[0].geometry.coordinates[0]).toBe(
      JSON.parse(original).features[0].geometry.coordinates[0] + 1
    );
  });

  it('seeds an empty document', async () => {
    await write(fakeDocument(''), '{\n  "type": "FeatureCollection",\n  "features": []\n}\n');
    expect(appliedEdits).toEqual(['{\n  "type": "FeatureCollection",\n  "features": []\n}\n']);
  });

  it('overwrites a document holding invalid JSON', async () => {
    await write(fakeDocument('{ "type": '), '{"type":"FeatureCollection","features":[]}');
    expect(appliedEdits).toHaveLength(1);
  });
});
