import { guideHeight, tourOffset, scrollBox, visibleStops, type Stop } from '../lib/controlTour';
import en from '../i18n/locales/en';
import te from '../i18n/locales/te';
import hi from '../i18n/locales/hi';
import bn from '../i18n/locales/bn';
import as from '../i18n/locales/as';
import gu from '../i18n/locales/gu';
import kn from '../i18n/locales/kn';
import ml from '../i18n/locales/ml';
import mr from '../i18n/locales/mr';
import ne from '../i18n/locales/ne';
import or from '../i18n/locales/or';
import pa from '../i18n/locales/pa';
import ta from '../i18n/locales/ta';
const point: Stop = { x: 30, y: 72, width: 100, height: 50, name: 'Search', purpose: 'tap' };
const show = (...values: (Stop | undefined)[]) => visibleStops(values, 360, 720, 24, 32, ['Close']);
it('filters invalid and offscreen controls including clipped carousel items', () => {
  expect(
    show(
      undefined,
      ...[
        { x: -25 },
        { y: 8 },
        { y: 650 },
        { x: 310 },
        { height: 590 },
        { width: 0 },
        { x: NaN },
        { name: 'Close' },
      ].map((p) => ({ ...point, ...p })),
    ),
  ).toEqual([]);
});
it('keeps different actions with matching labels and orders visible controls', () => {
  const input: Stop = { ...point, y: 38, purpose: 'field' };
  const other = { ...point, x: 160, name: 'People' };
  expect(show(other, point, input, { ...point, y: 180 })).toEqual([input, point, other]);
});
it.each(Object.entries({ en, te, hi, as, bn, gu, kn, ml, mr, ne, or, pa, ta }))(
  'provides every guided action in %s',
  (code, locale) => {
    expect(Object.keys(locale.controlTour).sort()).toEqual(Object.keys(en.controlTour).sort());
    for (const k of Object.keys(en.controlTour) as (keyof typeof en.controlTour)[]) {
      const s = locale.controlTour[k];
      expect(s.trim().length).toBeGreaterThan(3);
      if (code !== 'en') expect(s).not.toBe(en.controlTour[k]);
    }
  },
);

it('demonstrates scrolling only if the contents extend beyond the viewport', () => {
  const frame = { x: 16, y: 84, width: 312, height: 330 };
  expect(scrollBox(frame, frame, false)).toBeUndefined();
  expect(scrollBox(frame, { ...frame, height: 920 }, false)).toMatchObject({
    purpose: 'vertical',
    height: 124,
  });
  expect(scrollBox(frame, { ...frame, width: 480 }, true)).toMatchObject({
    purpose: 'horizontal',
    width: 124,
  });
  expect(scrollBox(frame, { ...frame, height: 920 }, true)).toBeUndefined();
});

it.each([27, 31])('aligns the guide with native dialogs and screens at a %i point inset', (top) => {
  expect(tourOffset('android', true, top)).toBe(0);
  expect(tourOffset('android', false, top)).toBe(top);
  expect(tourOffset('ios', false, top)).toBe(0);
});

it('includes all six bottom sheet options while keeping navigation-bar content out', () => {
  const options = ['Budget', 'Bills', 'Schemes', 'Projects', 'RTI', 'Hearings', 'Outside'].map(
    (name, i) => ({ ...point, name, y: 460 + 43 * i, height: 43 }),
  );
  for (const height of [691, 718, 760]) {
    expect(
      visibleStops(options, 360, guideHeight(true, height, 760, 27, 42), 27, 42, []).map(
        (s) => s.name,
      ),
    ).toEqual(['Budget', 'Bills', 'Schemes', 'Projects', 'RTI', 'Hearings']);
  }
  expect(guideHeight(false, 680, 800, 20, 38)).toBe(680);
});
