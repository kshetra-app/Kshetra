import React, {
  createContext,
  useContext,
  useRef,
  useEffect,
  useState,
  useCallback,
  forwardRef,
  useMemo,
} from 'react';
import {
  Dimensions,
  AccessibilityInfo,
  AppState,
  Keyboard,
  Switch as NativeSwitch,
  type SwitchProps,
  Modal as NativeModal,
  Platform,
  Pressable as NativePressable,
  TextInput as NativeInput,
  TouchableOpacity as NativeOpacity,
  View,
  Text,
  ScrollView as NativeScroll,
  type ScrollViewProps,
  StyleSheet,
  useWindowDimensions,
  PanResponder,
  type ModalProps,
  type PressableProps,
  type TextInputProps,
  type TouchableOpacityProps,
} from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import GuideHand from './GuideHand';
import {
  guideHeight,
  tourOffset,
  scrollBox,
  visibleStops,
  type Box,
  type Stop,
  type Purpose,
} from '../lib/controlTour';

type Target = {
  measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void;
};
type Item = {
  node: Target;
  describe: () => { name: string; purpose: Purpose; hint?: string } | undefined;
};
type Scope = {
  targets: Set<Item>;
  scrollers: Set<() => Promise<ReturnType<typeof scrollBox>>>;
  start: () => void;
};
const Context = createContext<Scope | null>(null);
export const useControlTour = () => useContext(Context)?.start;

// Read labels only when requested. Never inspect input values, execute render
// callbacks, simulate presses or save screen contents.
function caption(child: unknown, depth = 0): string {
  if (depth > 5) return '';
  if (typeof child === 'string') return child.trim();
  if (Array.isArray(child)) return child.map((c) => caption(c, depth + 1)).find(Boolean) || '';
  if (React.isValidElement<{ children?: unknown }>(child))
    return caption(child.props.children, depth + 1);
  return '';
}
function useTarget<T extends Target>(
  ref: React.ForwardedRef<T>,
  props: PressableProps | TextInputProps | TouchableOpacityProps,
  input = false,
  toggle = false,
) {
  const scope = useContext(Context);
  const nav = useContext(NavigationContext);
  const last = useRef(props);
  React.useLayoutEffect(() => {
    last.current = props;
  });
  const node = useRef<T | null>(null);
  const attach = useCallback(
    (el: T | null) => {
      node.current = el;
      if (typeof ref === 'function') return ref(el);
      if (ref) ref.current = el;
    },
    [ref],
  );
  useEffect(() => {
    if (!scope || !node.current) return;
    const item: Item = {
      node: node.current,
      describe() {
        const p = last.current;
        if (
          (nav && !nav.isFocused()) ||
          p.accessible === false ||
          p.accessibilityElementsHidden ||
          p.accessibilityState?.disabled
        )
          return;
        const field = p as TextInputProps;
        const button = p as PressableProps;
        if (
          input
            ? field.editable === false || field.readOnly
            : button.disabled || (!toggle && !button.onPress)
        )
          return;
        const name = (
          p.accessibilityLabel ||
          (input ? field.placeholder : caption(p.children)) ||
          ''
        ).trim();
        if (!name || name.length > 110 || !/[\p{L}]/u.test(name)) return;
        const role = p.accessibilityRole;
        const purpose: Purpose = input
          ? 'field'
          : role === 'switch' || role === 'checkbox'
            ? 'toggle'
            : p.accessibilityState?.expanded !== undefined
              ? 'expand'
              : role === 'tab' || role === 'radio' || p.accessibilityState?.selected !== undefined
                ? 'choose'
                : role === 'link'
                  ? 'link'
                  : 'tap';
        return { name, purpose, hint: p.accessibilityHint };
      },
    };
    scope.targets.add(item);
    return () => {
      scope.targets.delete(item);
    };
  }, [scope, nav, input, toggle]);
  return attach;
}
// An informational stop needs no fake button or action.
export function GuideNote({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  const node = useRef<View>(null);
  const scope = useContext(Context);
  const nav = useContext(NavigationContext);
  useEffect(() => {
    if (!scope || !node.current) return;
    const item: Item = {
      node: node.current,
      describe: () =>
        nav && !nav.isFocused() ? undefined : { name: title, hint, purpose: 'info' },
    };
    scope.targets.add(item);
    return () => {
      scope.targets.delete(item);
    };
  }, [scope, nav, title, hint]);
  return (
    <View ref={node} collapsable={false}>
      {children}
    </View>
  );
}
export const Pressable = forwardRef<View, PressableProps>((p, r) => (
  <NativePressable {...p} ref={useTarget(r, p)} />
));
export type TextInput = NativeInput;
export const TextInput = forwardRef<NativeInput, TextInputProps>((p, r) => (
  <NativeInput {...p} ref={useTarget(r, p, true)} />
));
export const TouchableOpacity = forwardRef<
  React.ElementRef<typeof NativeOpacity>,
  TouchableOpacityProps
>((p, r) => <NativeOpacity {...p} ref={useTarget(r, p)} />);
export const Switch = forwardRef<React.ElementRef<typeof NativeSwitch>, SwitchProps>((p, r) => {
  const ref = useTarget(
    r,
    {
      accessibilityLabel: p.accessibilityLabel,
      accessibilityHint: p.accessibilityHint,
      accessibilityRole: 'switch',
      disabled: p.disabled || !(p.onValueChange || p.onChange),
    },
    false,
    true,
  );
  return <NativeSwitch {...p} ref={ref} />;
});
Switch.displayName = 'GuidedSwitch';
Pressable.displayName = 'GuidedPressable';
TextInput.displayName = 'GuidedInput';
TouchableOpacity.displayName = 'GuidedOpacity';

export type ScrollView = NativeScroll;
export const ScrollView = forwardRef<NativeScroll, ScrollViewProps>((p, ref) => {
  const scope = useContext(Context);
  const nav = useContext(NavigationContext);
  const inner = useRef<View>(null);
  const outer = useRef<NativeScroll>(null);
  const attach = useCallback(
    (el: NativeScroll | null) => {
      outer.current = el;
      if (typeof ref === 'function') return ref(el);
      if (ref) ref.current = el;
    },
    [ref],
  );
  useEffect(() => {
    if (!scope || p.innerViewRef || p.scrollEnabled === false) return;
    const item = async () => {
      if (nav && !nav.isFocused()) return;
      const node = outer.current?.getNativeScrollRef?.(),
        content = inner.current;
      if (!node || !content) return;
      const [viewport, inside] = await Promise.all([measure({ node }), measure({ node: content })]);
      if (!viewport || !inside || !inner.current) return;
      return scrollBox(viewport, inside, !!p.horizontal);
    };
    scope.scrollers.add(item);
    return () => {
      scope.scrollers.delete(item);
    };
  }, [nav, scope, p.innerViewRef, p.scrollEnabled, p.horizontal]);
  return (
    <NativeScroll
      {...p}
      innerViewRef={p.innerViewRef ?? (inner as React.RefObject<View>)}
      ref={attach}
    />
  );
});
ScrollView.displayName = 'GuidedScrollView';
function measure(item: { node: Target }): Promise<Box | undefined> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), 400);
    try {
      item.node.measureInWindow((x, y, width, height) => {
        clearTimeout(timer);
        resolve({ x, y, width, height });
      });
    } catch {
      clearTimeout(timer);
      resolve(undefined);
    }
  });
}
export function Modal({ children, ...props }: ModalProps) {
  // Standalone dialogs outside the app's tour and inset providers remain native.
  const parent = useContext(Context);
  if (!parent) return <NativeModal {...props}>{children}</NativeModal>;
  return (
    <NativeModal {...props}>
      <TourHost dialog>{children}</TourHost>
    </NativeModal>
  );
}

function DialogHandle({ start }: { start: () => void }) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const [pos, setPos] = useState({ x: width - 46, y: height * 0.32 });
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) + Math.abs(g.dx) > 6,
        onPanResponderMove: (_, g) => setPos({ x: g.moveX - 22, y: g.moveY - 22 }),
      }),
    [],
  );
  return (
    <View
      {...pan.panHandlers}
      style={{
        position: 'absolute',
        left: Math.max(0, Math.min(width - 44, pos.x)),
        top: Math.max(40, Math.min(height - 96, pos.y)),
        zIndex: 1000,
      }}
    >
      <NativePressable
        accessibilityRole="button"
        accessibilityLabel={t('controlTour.title')}
        onPress={start}
        style={styles.handle}
      >
        <Ionicons name="hand-left-outline" size={20} color="white" />
      </NativePressable>
    </View>
  );
}

export function TourHost({
  children,
  dialog = false,
}: {
  children: React.ReactNode;
  dialog?: boolean;
}) {
  const { width, height, fontScale } = useWindowDimensions();
  const { t, i18n } = useTranslation();
  const inset = useSafeAreaInsets();
  const top = inset?.top ?? 0,
    bottom = inset?.bottom ?? 0;
  const targets = useRef(new Set<Item>()).current;
  const [run, setRun] = useState(0);
  const [steps, setSteps] = useState<Stop[] | null>(null);
  const [index, setIndex] = useState(0);
  const [iteration, setIteration] = useState(0);
  const origin = useRef<{ x: number; y: number } | undefined>(undefined);
  const [reduce, setReduce] = useState(true);
  const close = useCallback(() => {
    setRun(0);
    setSteps(null);
    setIndex(0);
  }, []);
  const scope = useMemo(
    () => ({
      targets,
      scrollers: new Set<() => Promise<ReturnType<typeof scrollBox>>>(),
      start: () => {
        Keyboard.dismiss();
        setRun((v) => v + 1);
      },
    }),
    [targets],
  );
  useEffect(() => {
    if (!run) return;
    let alive = true;
    setSteps(null);
    setIndex(0);
    origin.current = undefined;
    const app = AppState.addEventListener('change', (s) => {
      if (s !== 'active') close();
    });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (alive) setReduce(v);
      })
      .catch(() => {});
    const timer = setTimeout(async () => {
      // Android dialog measurements already include their window offset.
      // The root screen alone needs the system bar added for our overlay.
      const measured = await Promise.all(
        [...targets].map(async (item) => {
          const description = item.describe();
          if (!description) return;
          const box = await measure(item);
          if (!box || !targets.has(item) || item.describe()?.name !== description.name) return;
          return {
            ...description,
            ...box,
            y: box.y + tourOffset(Platform.OS, dialog, top),
          };
        }),
      );
      if (!alive) return;
      const skip = [
        t('discovery.hubTitle'),
        t('discovery.tabs.guide'),
        t('discovery.screenHelp'),
        t('discovery.pageHelp.openHelp'),
        t('common.back'),
        t('common.close'),
      ];
      const frameHeight = guideHeight(
        Platform.OS === 'android',
        height,
        Dimensions.get('screen').height,
        top,
        bottom,
      );
      const available = visibleStops(measured, width, frameHeight, top, bottom, skip);
      const scrolls = await Promise.all([...scope.scrollers].map((fn) => fn()));
      if (!alive) return;
      for (const s of scrolls) {
        if (!s || available.some((v) => v.purpose === s.purpose)) continue;
        const projected = {
          ...s,
          y: s.y + tourOffset(Platform.OS, dialog, top),
          name: t('controlTour.scroll'),
        };
        available.push(...visibleStops([projected], width, frameHeight, top, bottom, skip));
      }
      setSteps(available);
    }, 450);
    return () => {
      alive = false;
      clearTimeout(timer);
      app.remove();
      motion.remove();
    };
  }, [
    run,
    width,
    height,
    fontScale,
    top,
    bottom,
    dialog,
    scope,
    targets,
    close,
    i18n?.language,
    t,
  ]);
  const step = steps?.[index];
  const last = index + 1 === (steps?.length ?? 0);
  const y = step
    ? step.y + (step.purpose === 'vertical' ? step.height / 2 : Math.min(step.height / 2, 38))
    : 0;
  const x = step ? step.x + step.width / 2 : 0;
  const above = y > height * 0.54;
  const go = (delta: number) => {
    origin.current = delta ? { x, y } : undefined;
    setIndex((v) => v + delta);
    setIteration((v) => v + 1);
  };
  return (
    <Context.Provider value={scope}>
      {children}
      {dialog && !run && <DialogHandle start={scope.start} />}
      {steps && (
        <NativeModal
          transparent
          statusBarTranslucent
          visible
          animationType="none"
          onRequestClose={close}
        >
          <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: '#05183344' }}>
            {step && (
              <>
                <View
                  pointerEvents="none"
                  style={[
                    styles.ring,
                    {
                      left: step.x - 2,
                      top: step.y - 2,
                      width: step.width + 4,
                      height: step.height + 4,
                    },
                  ]}
                />
                <GuideHand
                  from={origin.current}
                  fromAbove={
                    y + (step.purpose === 'vertical' ? 164 : 110) >
                    guideHeight(
                      Platform.OS === 'android',
                      height,
                      Dimensions.get('screen').height,
                      top,
                      bottom,
                    ) -
                      bottom
                  }
                  key={iteration + '-' + index}
                  x={x}
                  y={y}
                  gesture={
                    step.purpose === 'vertical'
                      ? 'scroll'
                      : step.purpose === 'horizontal'
                        ? 'drag'
                        : 'tap'
                  }
                  reduced={reduce}
                  mirrored={x > width * 0.65}
                />
              </>
            )}
            <View
              style={[
                styles.card,
                above ? { top: top + 10 } : { bottom: bottom + 14 },
                { maxHeight: height * 0.4 },
              ]}
            >
              <NativeScroll contentContainerStyle={{ gap: 8, padding: 14 }}>
                <View style={styles.row}>
                  <Text accessibilityRole="header" style={styles.title}>
                    {step ? step.name : t('controlTour.title')}
                  </Text>
                  {step && (
                    <Text style={{ color: '#12645C', fontWeight: '700' }}>
                      {index + 1} / {steps.length}
                    </Text>
                  )}
                </View>
                <Text accessibilityLiveRegion="polite" style={styles.body}>
                  {step?.hint || t(('controlTour.' + (step?.purpose ?? 'empty')) as any)}
                </Text>
                <View style={styles.row}>
                  <NativePressable
                    accessibilityRole="button"
                    onPress={close}
                    style={styles.secondary}
                  >
                    <Text style={styles.label}>{t('onboarding.skip')}</Text>
                  </NativePressable>
                  {index > 0 && (
                    <NativePressable
                      accessibilityRole="button"
                      accessibilityLabel={t('common.back')}
                      onPress={() => go(-1)}
                      style={styles.icon}
                    >
                      <Ionicons name="arrow-back" size={20} color="#123653" />
                    </NativePressable>
                  )}
                  {step && (
                    <NativePressable
                      accessibilityRole="button"
                      accessibilityLabel={t('mapTour.replay')}
                      onPress={() => go(0)}
                      style={styles.icon}
                    >
                      <Ionicons name="refresh" size={20} color="#123653" />
                    </NativePressable>
                  )}
                  <NativePressable
                    accessibilityRole="button"
                    onPress={last || !step ? close : () => go(1)}
                    style={[styles.secondary, { backgroundColor: '#00655F' }]}
                  >
                    <Text style={[styles.label, { color: 'white' }]}>
                      {last || !step ? t('common.done') : t('common.next')}
                    </Text>
                  </NativePressable>
                </View>
              </NativeScroll>
            </View>
          </View>
        </NativeModal>
      )}
    </Context.Provider>
  );
}
const styles = StyleSheet.create({
  handle: {
    backgroundColor: '#075951',
    borderWidth: 2,
    borderColor: 'white',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderColor: '#ffca38',
    borderRadius: 15,
    borderWidth: 3,
    backgroundColor: '#fff6d622',
  },
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: 'white',
    borderRadius: 20,
    elevation: 10,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  title: { flex: 1, color: '#0A2942', fontSize: 18, fontWeight: '700' },
  body: { color: '#254358', fontSize: 16 },
  icon: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#edf4f7',
    borderRadius: 12,
  },
  secondary: {
    flex: 1,
    minWidth: 68,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#edf4f7',
    padding: 6,
    borderRadius: 12,
  },
  label: { fontSize: 15, textAlign: 'center', fontWeight: '700', color: '#123653' },
});
