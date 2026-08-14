import { beforeEach, describe, expect, it } from 'vitest';
import { GeojsonEditorProvider } from '../../src/extension/geojsonEditorProvider';
import { appliedEdits, fakeDocument } from '../helpers/vscodeStub';
import { sampleCrlf, sampleLf } from '../helpers/sample';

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
  it.each([
    ['CRLF', sampleCrlf],
    ['LF', sampleLf],
  ])('does not write a no-op round-trip of the %s sample', async (_name, original) => {
    await write(fakeDocument(original), JSON.stringify(JSON.parse(original), null, 2));
    expect(appliedEdits).toEqual([]);
  });

  it('does not write when only the key order differs', async () => {
    const doc = fakeDocument('{\n  "properties": null,\n  "type": "Feature"\n}');
    await write(doc, '{"type":"Feature","properties":null}');
    expect(appliedEdits).toEqual([]);
  });

  it('writes a real edit to a CRLF document without converting it', async () => {
    const changed = JSON.parse(sampleCrlf);
    changed.features[0].geometry.coordinates[0] += 1;

    await write(fakeDocument(sampleCrlf), JSON.stringify(changed, null, 2));

    expect(appliedEdits).toHaveLength(1);
    const written = appliedEdits[0];
    expect(written).toContain('\r\n');
    expect(/[^\r]\n/.test(written)).toBe(false); // no bare LF slipped through
    expect(/\r?\n$/.test(written)).toBe(/\r?\n$/.test(sampleCrlf));
    expect(JSON.parse(written).features[0].geometry.coordinates[0]).toBe(
      JSON.parse(sampleCrlf).features[0].geometry.coordinates[0] + 1
    );
  });

  it('writes a real edit to an LF document without introducing CRLF', async () => {
    const changed = JSON.parse(sampleLf);
    changed.features[0].geometry.coordinates[0] += 1;

    await write(fakeDocument(sampleLf), JSON.stringify(changed, null, 2));

    expect(appliedEdits).toHaveLength(1);
    expect(appliedEdits[0]).not.toContain('\r');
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
