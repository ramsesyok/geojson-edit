import { describe, expect, it } from 'vitest';
import { fromLonLat } from 'ol/proj';
import {
  metersToProjectedRadius,
  projectedRadiusToMeters,
} from '../../src/webview/editor/map/circle';

describe('circle radius conversion', () => {
  it('round-trips at any latitude', () => {
    for (const lat of [0, 35.7, -33.9, 60, -70]) {
      const center = fromLonLat([139, lat]);
      const meters = 25_000;
      const back = projectedRadiusToMeters(metersToProjectedRadius(meters, center), center);
      expect(back).toBeCloseTo(meters, 6);
    }
  });

  it('leaves the radius unstretched at the equator', () => {
    const center = fromLonLat([0, 0]);
    expect(metersToProjectedRadius(1000, center)).toBeCloseTo(1000, 6);
  });

  it('stretches the projected radius away from the equator', () => {
    // Web Mercator inflates distances by sec(latitude).
    const center = fromLonLat([0, 60]);
    expect(metersToProjectedRadius(1000, center)).toBeCloseTo(2000, 0);
  });
});
