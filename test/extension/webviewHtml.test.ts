import { describe, expect, it } from 'vitest';
import { getEditorHtml } from '../../src/extension/webviewHtml';

const CSP_SOURCE = 'https://file+.vscode-resource.vscode-cdn.net';

const webview = {
  cspSource: CSP_SOURCE,
  asWebviewUri: (uri: { parts: string[] }) => `${CSP_SOURCE}/${uri.parts.slice(1).join('/')}`,
} as never;

function csp(html: string): Record<string, string> {
  const content = /content="([^"]+)"/.exec(html)?.[1];
  if (!content) {
    throw new Error('no Content-Security-Policy found');
  }
  return Object.fromEntries(
    content.split(';').map((d) => {
      const [name, ...value] = d.trim().split(/\s+/);
      return [name, value.join(' ')];
    })
  );
}

describe('webview content security policy', () => {
  const html = getEditorHtml(webview, { parts: ['ext'] } as never);
  const directives = csp(html);

  it('denies everything by default', () => {
    expect(directives['default-src']).toBe("'none'");
  });

  // The offline / air-gapped guarantee: the only origin the webview may open a
  // connection to is the extension's own resource origin, which VSCode serves
  // from disk. Any real remote host would need a directive naming it.
  it('allows connections only to the extension resource origin', () => {
    expect(directives['connect-src']).toBe(CSP_SOURCE);
  });

  it('has no directive naming a remote host', () => {
    for (const [name, value] of Object.entries(directives)) {
      for (const token of value.split(/\s+/)) {
        if (/^(https?|wss?):\/\//.test(token)) {
          expect(`${name}=${token}`).toBe(`${name}=${CSP_SOURCE}`);
        }
      }
    }
  });

  it('has no wildcard scheme source', () => {
    expect(html).not.toMatch(/(?:^|[\s;"])(?:https?|\*):(?:\s|;|")/);
  });

  it('runs only nonce-tagged scripts, with no eval', () => {
    expect(directives['script-src']).toMatch(/^'nonce-[A-Za-z0-9]{32}'$/);
    expect(html).not.toContain('unsafe-eval');
  });

  it('gives every script tag the nonce', () => {
    const nonce = /'nonce-([A-Za-z0-9]+)'/.exec(html)?.[1];
    const scripts = html.match(/<script[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    for (const tag of scripts) {
      expect(tag).toContain(`nonce="${nonce}"`);
    }
  });

  it('uses a fresh nonce per render', () => {
    const first = /'nonce-([A-Za-z0-9]+)'/.exec(html)?.[1];
    const second = /'nonce-([A-Za-z0-9]+)'/.exec(
      getEditorHtml(webview, { parts: ['ext'] } as never)
    )?.[1];
    expect(first).not.toBe(second);
  });

  it('loads the script, style and basemap from the extension origin', () => {
    for (const url of html.match(/https?:\/\/[^"\s]+/g) ?? []) {
      expect(url.startsWith(CSP_SOURCE)).toBe(true);
    }
    expect(html).toContain('world.pmtiles');
  });
});
