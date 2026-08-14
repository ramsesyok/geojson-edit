// Browser globals the webview relies on that jsdom does not provide.
// Loaded as a vitest setupFile, so it runs before any test module.

/** Every URL something tried to fetch. Should only ever be the pmtiles URI. */
export const fetchedUrls: string[] = [];

// jsdom has no ResizeObserver, which ol/Map observes its target with. Tests
// never give the map a non-zero size, so ol skips rendering and no canvas
// implementation is needed — only the constructor has to succeed.
class NoopResizeObserver implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver ??= NoopResizeObserver;

// Record and refuse every network call, so a test can assert that the only
// request the webview ever makes is for the bundled basemap.
globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
  fetchedUrls.push(String(input));
  throw new Error('network disabled in tests');
};
