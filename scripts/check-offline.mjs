// Verifies that what actually ships cannot reach the network.
//
// The CSP in the webview HTML is the enforced guarantee (see
// test/extension/webviewHtml.test.ts); this checks the built artifacts for
// anything that suggests a remote dependency crept into the bundle.
//
// Run after `npm run build`:  node scripts/check-offline.mjs
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const ARTIFACTS = [
  'out/webview/webview.js',
  'out/webview/webview.css',
  'out/extension/extension.js',
  'out/extension/geojsonEditorProvider.js',
  'out/extension/webviewHtml.js',
  'out/extension/documentText.js',
  'out/extension/protocol.js',
];

// Hosts that may appear as string constants. None of these are ever requested:
// XML namespace identifiers are just names, and the React URL is part of an
// error message. Anything else must be justified before it is added here.
const ALLOWED_HOSTS = new Map([
  ['www.w3.org', 'XML/SVG namespace identifiers'],
  ['www.opengis.net', 'GML / EPSG namespace identifiers'],
  ['reactjs.org', 'React production error message text'],
  ['react.dev', 'React production error message text'],
]);

// APIs that would open a connection. `fetch` is excluded: the basemap loader
// legitimately fetches the bundled .pmtiles through the webview resource
// origin, and the CSP restricts where any fetch may go.
const FORBIDDEN_APIS = [
  'WebSocket',
  'EventSource',
  'sendBeacon',
  'importScripts',
  'navigator.geolocation',
];

let failures = 0;
const fail = (msg) => {
  console.error(`  FAIL  ${msg}`);
  failures++;
};

console.log('checking shipped artifacts for network dependencies\n');

for (const rel of ARTIFACTS) {
  const path = resolve(root, rel);
  if (!existsSync(path)) {
    fail(`${rel} is missing — run \`npm run build\` first`);
    continue;
  }
  const source = readFileSync(path, 'utf8');

  const hosts = new Set();
  for (const [, host] of source.matchAll(/(?:https?|wss?):\/\/([a-zA-Z0-9.-]+)/g)) {
    hosts.add(host);
  }
  const unexpected = [...hosts].filter((h) => !ALLOWED_HOSTS.has(h));
  if (unexpected.length > 0) {
    fail(`${rel} references unexpected host(s): ${unexpected.join(', ')}`);
  }

  const found = FORBIDDEN_APIS.filter((api) => source.includes(api));
  if (found.length > 0) {
    fail(`${rel} uses ${found.join(', ')}`);
  }

  if (unexpected.length === 0 && found.length === 0) {
    const known = [...hosts].map((h) => `${h} (${ALLOWED_HOSTS.get(h)})`);
    console.log(`  ok    ${rel}${known.length ? `\n          string constants: ${known.join(', ')}` : ''}`);
  }
}

// The extension host runs with full Node privileges, so it gets a stricter rule:
// it must not speak to the network at all.
const hostSources = ARTIFACTS.filter((a) => a.startsWith('out/extension/'));
for (const rel of hostSources) {
  const path = resolve(root, rel);
  if (!existsSync(path)) {
    continue;
  }
  const code = readFileSync(path, 'utf8').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
  for (const pattern of [/\bfetch\s*\(/, /require\(['"](?:node:)?(?:http|https|net|dns|tls)['"]\)/]) {
    if (pattern.test(code)) {
      fail(`${rel} performs network access (${pattern})`);
    }
  }
}

console.log(
  failures === 0
    ? '\nno network dependencies found'
    : `\n${failures} problem(s) found`
);
process.exit(failures === 0 ? 0 : 1);
