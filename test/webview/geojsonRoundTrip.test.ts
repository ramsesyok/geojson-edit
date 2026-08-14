import { describe, expect, it } from 'vitest';
import VectorSource from 'ol/source/Vector';
import CircleGeom from 'ol/geom/Circle';
import { loadGeojsonText, serializeGeojson } from '../../src/webview/editor/map/geojsonLayer';

const INPUT = {
  type: 'FeatureCollection',
  name: 'top-level foreign member',
  features: [
    {
      type: 'Feature',
      id: 'tokyo-1',
      geometry: { type: 'Point', coordinates: [139.7671, 35.6812] },
      properties: { name: '東京', color: '#ff0000' },
      customMember: 42,
    },
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
      properties: { name: 'circle', radius: 12345.67 },
    },
    {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]],
      },
      properties: null,
      bbox: [0, 0, 1, 1],
    },
  ],
};

/** A serialized feature, loose enough to assert on ids and foreign members. */
interface OutFeature {
  geometry: { type: string; coordinates: unknown };
  properties: Record<string, number | string>;
  id?: string | number;
  bbox?: unknown;
  [foreignMember: string]: unknown;
}

function roundTrip(input: unknown): {
  source: VectorSource;
  out: { type: string; features: OutFeature[] } & Record<string, unknown>;
} {
  const source = new VectorSource();
  loadGeojsonText(source, JSON.stringify(input));
  return { source, out: JSON.parse(serializeGeojson(source)) };
}

describe('GeoJSON round-trip', () => {
  it('keeps every feature', () => {
    const { source, out } = roundTrip(INPUT);
    expect(source.getFeatures()).toHaveLength(3);
    expect(out.features).toHaveLength(3);
    expect(out.type).toBe('FeatureCollection');
  });

  it('preserves coordinates exactly at 7 decimals', () => {
    const { out } = roundTrip(INPUT);
    expect(out.features[0].geometry).toEqual({
      type: 'Point',
      coordinates: [139.7671, 35.6812],
    });
    expect(out.features[2].geometry).toEqual({
      type: 'Polygon',
      coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]],
    });
  });

  it('preserves feature ids, properties and foreign members', () => {
    const { out } = roundTrip(INPUT);
    expect(out.features[0].id).toBe('tokyo-1');
    expect(out.features[0].properties).toEqual({ name: '東京', color: '#ff0000' });
    expect(out.features[0].customMember).toBe(42);
  });

  it('preserves top-level foreign members', () => {
    const { out } = roundTrip(INPUT);
    expect(out.name).toBe('top-level foreign member');
  });

  it('reads a Point with a radius as a Circle and writes it back', () => {
    const { source, out } = roundTrip(INPUT);
    expect(source.getFeatures()[1].getGeometry()).toBeInstanceOf(CircleGeom);
    expect(out.features[1].geometry).toEqual({
      type: 'Point',
      coordinates: [2.3522, 48.8566],
    });
    expect(out.features[1].properties.radius).toBeCloseTo(12345.67, 1);
  });

  it('drops bbox, which an edit would make stale', () => {
    const { out } = roundTrip(INPUT);
    expect(out.features[2].bbox).toBeUndefined();
  });

  it('is stable: a second round-trip changes nothing', () => {
    const first = serializeGeojson(roundTrip(INPUT).source);
    const second = serializeGeojson(roundTrip(JSON.parse(first)).source);
    expect(second).toBe(first);
  });

  it('leaves the source empty for invalid JSON instead of throwing', () => {
    const source = new VectorSource();
    loadGeojsonText(source, '{ "type": "Feature');
    expect(source.getFeatures()).toEqual([]);
  });

  it('accepts a bare Feature as well as a FeatureCollection', () => {
    const source = new VectorSource();
    loadGeojsonText(source, JSON.stringify(INPUT.features[0]));
    expect(source.getFeatures()).toHaveLength(1);
  });

  it('skips a malformed feature but keeps the rest', () => {
    const source = new VectorSource();
    loadGeojsonText(
      source,
      JSON.stringify({
        type: 'FeatureCollection',
        features: [{ type: 'Feature', geometry: { type: 'Nonsense' } }, INPUT.features[0]],
      })
    );
    expect(source.getFeatures()).toHaveLength(1);
  });
});
