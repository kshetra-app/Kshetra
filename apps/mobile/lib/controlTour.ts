export type Box = { x: number; y: number; width: number; height: number };
export type Purpose = 'tap' | 'toggle' | 'field' | 'expand' | 'choose' | 'link';
export type Stop = Box & { name: string; purpose: Purpose; hint?: string };

// Only measure the active viewport. Sorting by row makes the path predictable
// even when a list has recycled its cells in a different mount order.
export function visibleStops(
  items: (Stop | undefined)[],
  width: number,
  height: number,
  top: number,
  bottom: number,
  skip: string[],
): Stop[] {
  const seen = new Set<string>();
  return items
    .filter(
      (s): s is Stop =>
        !!s &&
        [s.x, s.y, s.width, s.height].every(Number.isFinite) &&
        s.width >= 12 &&
        s.height >= 12 &&
        s.width <= width + 2 &&
        s.height <= height * 0.5 &&
        s.x >= -2 &&
        s.x + s.width <= width + 2 &&
        s.y >= top - 3 &&
        s.y + s.height <= height - bottom + 2 &&
        !skip.includes(s.name),
    )
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .filter((s) => {
      const id = s.purpose + '|' + s.name;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
}
