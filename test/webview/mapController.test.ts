// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Feature from 'ol/Feature';
import { MapController } from '../../src/webview/editor/map/MapController';
import { postedMessages, resetPostedMessages } from '../helpers/vscodeApiStub';
import { fetchedUrls } from '../helpers/setup';
import { sameGeojsonContent } from '../../src/extension/documentText';

const DOC = JSON.stringify({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [139.7671, 35.6812] },
      properties: { name: 'tokyo' },
    },
    {
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: [[0, 0], [10, 10]] },
      properties: { name: 'line' },
    },
  ],
});

let target: HTMLDivElement;
let controller: MapController;
let features: Feature[] = [];

function edits(): unknown[] {
  return postedMessages.filter((m) => m.type === 'edit');
}

/** Let the 300 ms sync debounce fire. */
function flush(): void {
  vi.advanceTimersByTime(1000);
}

beforeEach(() => {
  vi.useFakeTimers();
  resetPostedMessages();
  // The bundled basemap cannot be fetched in tests; the controller logs and
  // carries on, which is not what these tests are about.
  vi.spyOn(console, 'error').mockImplementation(() => {});

  target = document.createElement('div');
  document.body.appendChild(target);
  controller = new MapController(
    target,
    'stub://world.pmtiles',
    undefined,
    undefined,
    (f) => {
      features = f;
    }
  );
  controller.loadFromHost(DOC);
  resetPostedMessages();
});

afterEach(() => {
  controller.dispose();
  target.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('selection does not edit the document', () => {
  // Regression for #17: ol's Select used to highlight via Feature.setStyle(),
  // which fires changefeature and was mistaken for a real edit.
  it('posts no edit when a feature is selected', () => {
    controller.requestSelect(features[0], false);
    flush();
    expect(edits()).toEqual([]);
  });

  it('posts no edit when the selection is cleared with Esc', () => {
    controller.requestSelect(features[0], false);
    flush();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flush();
    expect(edits()).toEqual([]);
  });

  it('posts no edit when the selection moves to another feature', () => {
    controller.requestSelect(features[0], false);
    flush();
    controller.requestSelect(features[1], false);
    flush();
    expect(edits()).toEqual([]);
  });

  it('posts no edit when the tool changes while a feature is selected', () => {
    controller.requestSelect(features[0], false);
    flush();
    controller.setTool('Point');
    controller.setTool('modify');
    flush();
    expect(edits()).toEqual([]);
  });

  it('reports no unconfirmed changes just for selecting', () => {
    const dirty: boolean[] = [];
    const c = new MapController(target, 'stub://world.pmtiles', undefined, (d) => dirty.push(d));
    c.loadFromHost(DOC);
    let list: Feature[] = [];
    c.requestSelect((list = c['source'].getFeatures())[0], false);
    flush();
    expect(list).toHaveLength(2);
    expect(dirty.filter(Boolean)).toEqual([]);
    c.dispose();
  });
});

describe('real changes still reach the host', () => {
  it('posts an edit when a feature is deleted', () => {
    controller.deleteFeature(features[0]);
    flush();
    expect(edits()).toHaveLength(1);
  });

  it('posts an edit when a selected feature is moved and committed', () => {
    controller.requestSelect(features[0], false);
    features[0].getGeometry()?.translate(1000, 1000);
    controller.commitEdit();
    flush();
    expect(edits()).toHaveLength(1);
  });

  it('holds a map edit back until it is committed', () => {
    controller.requestSelect(features[0], false);
    features[0].getGeometry()?.translate(1000, 1000);
    flush();
    expect(edits()).toEqual([]); // still a draft
    controller.commitEdit();
    flush();
    expect(edits()).toHaveLength(1);
  });

  it('restores the original content when an edit is reverted', () => {
    controller.requestSelect(features[0], false);
    features[0].getGeometry()?.translate(1000, 1000);
    controller.revertEdit();
    controller.commitEdit();
    flush();
    // Committing always re-serializes, and the result never matches the host's
    // own formatting byte for byte, so a message is still sent. What matters is
    // that its content is unchanged — the host-side guard (#18) then drops it.
    for (const e of edits()) {
      expect(sameGeojsonContent((e as { text: string }).text, DOC)).toBe(true);
    }
  });

  it('keeps the file order when a feature is moved', () => {
    // ol's VectorSource hands features back in R-tree order, which reshuffles
    // once a geometry changes. Editing one feature must not rewrite the rest.
    controller.requestSelect(features[1], false);
    features[1].getGeometry()?.translate(500_000, 500_000);
    controller.commitEdit();
    flush();

    const posted = JSON.parse((edits()[0] as { text: string }).text);
    expect(posted.features.map((f: { properties: { name: string } }) => f.properties.name)).toEqual(
      ['tokyo', 'line']
    );
  });

  it('reports the feature list in file order after an edit', () => {
    controller.requestSelect(features[1], false);
    features[1].getGeometry()?.translate(500_000, 500_000);
    controller.commitEdit();
    flush();
    expect(features.map((f) => f.get('name'))).toEqual(['tokyo', 'line']);
  });
});

describe('dispose releases everything it took', () => {
  it('removes every window listener it added', () => {
    const added = new Set<string>();
    const removed = new Set<string>();
    const addSpy = vi
      .spyOn(window, 'addEventListener')
      .mockImplementation((type, fn) => added.add(`${type}:${String(fn)}`));
    const removeSpy = vi
      .spyOn(window, 'removeEventListener')
      .mockImplementation((type, fn) => removed.add(`${type}:${String(fn)}`));

    const c = new MapController(target, 'stub://world.pmtiles');
    c.dispose();

    addSpy.mockRestore();
    removeSpy.mockRestore();
    expect(added.size).toBeGreaterThan(0);
    expect([...added].filter((k) => !removed.has(k))).toEqual([]);
  });

  it('cancels its own pending sync', () => {
    controller.deleteFeature(features[0]); // schedules a debounced sync
    controller.dispose();
    flush();
    // ol keeps its own scheduled callbacks, so the raw timer count stays > 0;
    // what must not survive is the sync this controller scheduled.
    expect(edits()).toEqual([]);
  });

  it('tears down the map object graph', () => {
    const map = controller['map'];
    controller.dispose();
    expect(map.getInteractions().getLength()).toBe(0);
    expect(map.getTarget()).toBeFalsy();
  });

  it('stops posting after dispose', () => {
    controller.dispose();
    resetPostedMessages();
    features[1].getGeometry()?.translate(1000, 1000);
    controller.deleteFeature(features[0]);
    flush();
    expect(edits()).toEqual([]);
  });

  it('detaches the map from its target', () => {
    controller.dispose();
    expect(target.children).toHaveLength(0);
  });
});
