import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

// Tests resolve modules the same way the production bundle does (vite), so a
// test importing `ol/...` or `./circle` sees exactly what ships.
export default defineConfig({
  resolve: {
    alias: [
      // The extension host imports `vscode`, which only exists inside VSCode.
      { find: /^vscode$/, replacement: resolve(__dirname, 'test/helpers/vscodeStub.ts') },
      // The webview bridge calls acquireVsCodeApi() at import time.
      {
        find: /^\.\.?\/(?:\.\.\/)*vscodeApi$/,
        replacement: resolve(__dirname, 'test/helpers/vscodeApiStub.ts'),
      },
    ],
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // Only the map tests need a DOM; they opt in with `@vitest-environment jsdom`.
    setupFiles: [resolve(__dirname, 'test/helpers/setup.ts')],
  },
});
