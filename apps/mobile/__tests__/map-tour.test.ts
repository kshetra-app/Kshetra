import { mapExample, tourSteps } from '../lib/mapTour';
import { findConstituencyAtPoint, pointInPolygon } from '@kshetra/shared';
import { enrichIndiaGeoJSON } from '../lib/enrichGeoJSON';
import fs from 'fs';
import path from 'path';

describe('Guided map', () => {
  it('only teaches mounted controls and offers practice only for real geometry', () => {
    expect(tourSteps(true, (s) => s === 'state' || s === 'legend', true)).toEqual([
      'state',
      'zoom',
      'drag',
      'legend',
      'national',
    ]);
    expect(tourSteps(false, () => false, false)).toEqual(['zoom', 'drag']);
    expect(tourSteps(false, () => true, true)).toEqual([
      'state',
      'zoom',
      'drag',
      'legend',
      'compare',
      'tilt',
      'reset',
      'local',
    ]);
  });
  it('places the national tap inside the state resolved by the map handler', () => {
    const india = enrichIndiaGeoJSON(
      JSON.parse(
        fs.readFileSync(path.resolve(__dirname, '../data/india-states-overview.json'), 'utf8'),
      ),
    );
    const target = mapExample(india.features, true)!;
    const hit = findConstituencyAtPoint(...target.center, india);
    expect(hit?.properties.STATE_CODE).toBeTruthy();
    expect(hit?.properties.STATE_CODE).toBe(target.properties.STATE_CODE);
  });
  it('prefers the saved seat and avoids holes and missing boundaries', () => {
    const rings: any = [
      [
        [70, 10],
        [74, 10],
        [74, 14],
        [70, 14],
        [70, 10],
      ],
      [
        [71.7, 11.7],
        [72.3, 11.7],
        [72.3, 12.3],
        [71.7, 12.3],
        [71.7, 11.7],
      ],
    ];
    const seats = [1, 89].map((AC_NO) => ({
      properties: { AC_NO },
      geometry: { type: 'MultiPolygon', coordinates: [rings] },
    }));
    const target = mapExample(seats, false, 89)!;
    expect(target.properties.AC_NO).toBe(89);
    expect(pointInPolygon(target.center, rings)).toBe(true);
    expect(mapExample([{ properties: { AC_NO: 1 }, geometry: null }], false)).toBeNull();
  });
});
