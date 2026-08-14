import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// samples/sample.geojson is stored with LF and checked out with CRLF wherever
// core.autocrlf is on, so the working copy differs between Windows and CI.
// Both variants are derived here so the tests exercise the same two cases
// everywhere.
const raw = readFileSync(resolve(__dirname, '../../samples/sample.geojson'), 'utf8');

/** The sample, LF endings, no final newline. */
export const sampleLf = raw.replace(/\r\n/g, '\n');

/** The same content, CRLF endings. */
export const sampleCrlf = sampleLf.replace(/\n/g, '\r\n');
