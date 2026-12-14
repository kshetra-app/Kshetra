import { pointInPolygon } from '@kshetra/shared';

export type TourStep =
  'state' | 'zoom' | 'drag' | 'legend' | 'compare' | 'tilt' | 'reset' | 'local' | 'national';
export type Point = [number, number];
export type Box = { x: number; y: number; width: number; height: number };

export function tourSteps(national: boolean, visible: (key: TourStep) => boolean, target: boolean) {
  const steps: TourStep[] = ['state', 'zoom', 'drag', 'legend', 'compare', 'tilt', 'reset'];
  if (target) steps.push(national ? 'national' : 'local');
  return steps.filter(
    (step) => ['zoom', 'drag', 'national', 'local'].includes(step) || visible(step),
  );
}

// Select an interior point, not a vertex average (which can fall in water or a neighbouring seat).
export function mapExample(features: any[], national: boolean, preferred?: number) {
  const preferredFeature =
    preferred && !national
      ? features.find((f) => Number(f.properties?.AC_NO) === preferred)
      : undefined;
  for (const f of preferredFeature ? [preferredFeature, ...features] : features) {
    const p = f.properties;
    if (!(national ? p?.STATE_CODE : Number(p?.AC_NO))) continue;
    const geometry = f.geometry;
    const polygons: Point[][][] =
      geometry?.type === 'MultiPolygon'
        ? geometry.coordinates
        : geometry?.type === 'Polygon'
          ? [geometry.coordinates]
          : [];
    for (const rings of polygons) {
      if (!rings[0]?.length) continue;
      let west = Infinity,
        south = Infinity,
        east = -Infinity,
        north = -Infinity;
      for (const [x, y] of rings[0]) {
        west = Math.min(west, x);
        east = Math.max(east, x);
        south = Math.min(south, y);
        north = Math.max(north, y);
      }
      const span = Math.max(east - west, north - south);
      if (!Number.isFinite(span) || span <= 0) continue;
      for (const a of [0.5, 0.35, 0.65, 0.2, 0.8])
        for (const b of [0.5, 0.35, 0.65, 0.2, 0.8]) {
          const center: Point = [west + (east - west) * a, south + (north - south) * b];
          if (pointInPolygon(center, rings)) {
            return { center, span, properties: p };
          }
        }
    }
  }
  return null;
}
