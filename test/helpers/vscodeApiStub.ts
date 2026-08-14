// Stand-in for src/webview/editor/vscodeApi, which calls acquireVsCodeApi() at
// import time and only exists inside a real webview. Aliased in vitest.config.ts.
import type { FieldDef, HostToWebview, WebviewToHost } from '../../src/extension/protocol';

/** Every message the webview tried to send to the extension host. */
export const postedMessages: WebviewToHost[] = [];

export function resetPostedMessages(): void {
  postedMessages.length = 0;
}

export const vscode = {
  postMessage(msg: WebviewToHost): void {
    postedMessages.push(msg);
  },
  getState: <T>(): T | undefined => undefined,
  setState: <T>(_state: T): void => {},
};

export type { FieldDef, HostToWebview, WebviewToHost };
