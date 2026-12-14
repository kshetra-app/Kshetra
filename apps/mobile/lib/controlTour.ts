export type Box = { x: number; y: number; width: number; height: number };
export type Purpose =
  'info' | 'vertical' | 'horizontal' | 'tap' | 'toggle' | 'field' | 'expand' | 'choose' | 'link';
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

// Only demonstrate overflow on an actual, measured scrolling surface.
export function scrollBox(
  view: Box,
  content: Box,
  horizontal: boolean,
): (Box & { purpose: Purpose }) | undefined {
  if (
    horizontal
      ? content.width <= view.width + 2 || view.width < 125
      : content.height <= view.height + 2 || view.height < 125
  )
    return;
  const width = horizontal ? 124 : 44,
    height = horizontal ? Math.min(44, view.height) : 124;
  return {
    purpose: horizontal ? 'horizontal' : 'vertical',
    x: view.x + (view.width - width) / 2,
    y: view.y + (view.height - height) / 2,
    width,
    height,
  };
}

// Root and native dialogs use distinct Android coordinate origins.
export function tourOffset(platform: string, dialog: boolean, top: number) {
  return platform === 'android' && !dialog ? top : 0;
}

// Android window dimensions may already exclude both system bars.
// Bound by the real display as well as the app window for multi-window use.
export function guideHeight(
  android: boolean,
  windowHeight: number,
  displayHeight: number,
  top: number,
  bottom: number,
) {
  return android ? Math.min(displayHeight, windowHeight + top + bottom) : windowHeight;
}
