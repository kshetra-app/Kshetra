import React, { createRef, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ViewState } from '@maplibre/maplibre-react-native';
import { getMapCameraPadding } from '../lib/mapCamera';
import { mapExample, tourSteps, type TourStep, type Box, type Point } from '../lib/mapTour';
import { useAuthStore } from '../stores/auth';
import { useMyConstituencyStore } from '../stores/myConstituency';
import { getLocalizedConstituencyName } from '../lib/stateTranslations';
import GuideHand from './GuideHand';

export const createTourAnchors = () => ({
  state: createRef<View>(),
  legend: createRef<View>(),
  compare: createRef<View>(),
  tilt: createRef<View>(),
  reset: createRef<View>(),
});
type Anchors = ReturnType<typeof createTourAnchors>;
type Example = NonNullable<ReturnType<typeof mapExample>>;
interface Props {
  available: boolean;
  stateCode: string;
  replay: number;
  geography: any;
  map: React.RefObject<any>;
  camera: React.RefObject<any>;
  frame: React.RefObject<View | null>;
  anchors: Anchors;
  onTryTap: (p: Point) => void;
}
function measure(view: View | null): Promise<Box | null> {
  return new Promise((resolve) => {
    if (!view) return resolve(null);
    const timer = setTimeout(() => resolve(null), 500);
    view.measureInWindow((x, y, width, height) => {
      clearTimeout(timer);
      resolve(width && height ? { x, y, width, height } : null);
    });
  });
}

export default function MapWalkthrough({
  available,
  stateCode,
  replay,
  geography,
  map,
  camera,
  frame,
  anchors,
  onTryTap,
}: Props) {
  const { t, i18n } = useTranslation();
  const focused = useIsFocused();
  const ready = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user?.id);
  const home = useMyConstituencyStore((s) => s.home);
  const key = 'poligram:map-tour:1:' + (user ?? 'guest');
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Android measureInWindow excludes system bars. The transparent tour
  // covers them, so add the current safe inset in that coordinate space.
  const topOffset = Platform.OS === 'android' ? insets.top : 0;
  const [mode, setMode] = useState<'closed' | 'invite' | 'playing'>('closed');
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [index, setIndex] = useState(0);
  const [iteration, setIteration] = useState(0);
  const [origin, setOrigin] = useState<{ x: number; y: number }>();
  const [box, setBox] = useState<Box | null>(null);
  const [reduced, setReduced] = useState(true);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const [example, setExample] = useState<Example | null>(null);
  const active = focused && available && foreground && ready;
  const practice = useRef<Point | null>(null);
  useEffect(() => {
    if (mode !== 'closed' || !practice.current) return;
    const point = practice.current;
    practice.current = null;
    if (active) onTryTap(point);
  }, [mode, active, onTryTap]);
  const snapshot = useRef<ViewState | null>(null);
  const shown = useRef('');
  const lastReplay = useRef(0);
  const step = steps[index];
  const national = stateCode === 'IN';
  const tapStep = step === 'national' || step === 'local';
  const gesture = step === 'zoom' || step === 'drag' ? step : 'tap';
  const seen = () => {
    shown.current = key;
    void AsyncStorage.setItem(key, '1').catch(() => undefined);
  };
  const close = () => {
    seen();
    setMode('closed');
  };
  const play = () => {
    seen();
    const target = mapExample(
      geography?.features ?? [],
      national,
      home?.stateCode === stateCode ? home.acNo : undefined,
    );
    setExample(target);
    setSteps(tourSteps(national, (k) => !!anchors[k as keyof Anchors]?.current, !!target));
    setBox(null);
    setOrigin(undefined);
    setIndex(0);
    setMode('playing');
  };
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (mounted) setReduced(v);
      })
      .catch(() => undefined);
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const listener = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => {
      mounted = false;
      motion.remove();
      listener.remove();
    };
  }, []);
  useEffect(() => {
    if (!active) {
      setMode('closed');
      return;
    }
    if (replay !== lastReplay.current) {
      lastReplay.current = replay;
      play();
      return;
    }
    if (shown.current === key || mode !== 'closed' || !geography?.features?.length) return;
    let alive = true;
    const timer = setTimeout(() => {
      AsyncStorage.getItem(key)
        .then((value) => {
          if (alive && !value && shown.current !== key) setMode('invite');
        })
        .catch(() => undefined);
    }, 1300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [active, key, replay, mode, !!geography?.features?.length]);
  useEffect(() => {
    if (mode !== 'playing' || !active) return;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) =>
      timers.push(
        setTimeout(() => {
          if (!cancelled) fn();
        }, ms),
      );
    const nativeCamera = camera.current;
    const restore = (v: ViewState) =>
      nativeCamera?.setCamera({
        centerCoordinate: v.center,
        zoomLevel: v.zoom,
        pitch: v.pitch,
        bearing: v.bearing,
        padding: getMapCameraPadding(width, height),
        animationDuration: 0,
      });
    const prepare = async () => {
      const anchor = anchors[step as keyof Anchors];
      if (anchor) {
        const rect = await measure(anchor.current);
        if (cancelled) return;
        setBox(rect && { ...rect, y: rect.y + topOffset });
        if (step === 'tilt' && rect && !reduced) {
          const view: ViewState = await map.current.getViewState();
          if (cancelled) return;
          snapshot.current = view;
          later(
            () =>
              nativeCamera.setCamera({ pitch: view.pitch > 10 ? 0 : 48, animationDuration: 750 }),
            640,
          );
          later(() => nativeCamera.setCamera({ pitch: view.pitch, animationDuration: 850 }), 2000);
        }
        return;
      }
      const rect = await measure(frame.current);
      if (cancelled || !rect) return;
      const v: ViewState = await map.current.getViewState();
      if (cancelled) return;
      snapshot.current = v;
      const center = example?.center ?? v.center;
      const base = Math.max(2.5, Math.min(11, v.zoom));
      const span = example?.span ?? 1;
      const zoom = tapStep
        ? Math.max(2.5, Math.min(11.8, Math.log2((rect.width * 0.38 * 360) / (512 * span))))
        : base;
      const move = (position: Point, z: number, ms: number) =>
        nativeCamera.setCamera({
          centerCoordinate: position,
          zoomLevel: z,
          pitch: 0,
          bearing: 0,
          padding: { left: 0, right: 0, top: 0, bottom: 0 },
          animationDuration: ms,
        });
      move(center, zoom, 0);
      const x = rect.x + rect.width / 2,
        y = rect.y + topOffset + rect.height / 2;
      setBox({ x: x - 26, y: y - 26, width: 52, height: 52 });
      if (reduced || tapStep) return;
      const shifted: Point = [center[0] - (96 * 360) / (512 * 2 ** zoom), center[1]];
      later(
        () => move(step === 'zoom' ? center : shifted, step === 'zoom' ? zoom + 1.5 : zoom, 960),
        640,
      );
      later(() => move(center, zoom, 1024), 1984);
    };
    later(() => {
      void prepare().catch(() => {
        if (!cancelled && !anchors[step as keyof Anchors]) setBox(null);
      });
    }, 140);
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      if (snapshot.current) restore(snapshot.current);
      snapshot.current = null;
    };
  }, [
    mode,
    active,
    step,
    iteration,
    width,
    height,
    topOffset,
    reduced,
    example,
    map,
    frame,
    camera,
    anchors,
  ]);

  if (!active || mode === 'closed') return null;
  const intro = mode === 'invite';
  const last = index === steps.length - 1;
  const top = box && box.y + box.height / 2 > height * 0.58;
  const go = (n: number) => {
    setOrigin(
      box && n !== index ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : undefined,
    );
    setBox(null);
    setIndex(n);
    setIteration((v) => v + 1);
  };
  const tryTap = () => {
    if (!example) return;
    practice.current = example.center;
    close();
  };
  const label =
    tapStep && example
      ? national
        ? example.properties.STATE_NAME_LOCAL || example.properties.STATE_NAME
        : getLocalizedConstituencyName(
            Number(example.properties.AC_NO),
            stateCode,
            example.properties.AC_NAME,
            i18n.language,
          )
      : null;
  const control = (text: string, action: () => void, primary = false) => (
    <Pressable
      accessibilityRole="button"
      style={[styles.button, primary && styles.primary]}
      onPress={action}
    >
      <Text
        style={{
          fontSize: 15,
          fontWeight: '700',
          color: primary ? '#fff' : '#164360',
          textAlign: 'center',
        }}
      >
        {text}
      </Text>
    </Pressable>
  );
  return (
    <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={close}>
      <View
        style={[
          styles.fill,
          {
            justifyContent: intro ? 'center' : top ? 'flex-start' : 'flex-end',
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 16,
            backgroundColor: intro ? '#04182D99' : '#071F3933',
          },
        ]}
      >
        {!intro && box && (
          <>
            {gesture === 'tap' && (
              <View
                pointerEvents="none"
                style={[
                  styles.ring,
                  { left: box.x - 4, top: box.y - 4, width: box.width + 8, height: box.height + 8 },
                ]}
              />
            )}
            <GuideHand
              key={step + iteration}
              from={origin}
              x={box.x + box.width / 2}
              y={box.y + box.height / 2 + (gesture === 'tap' && !tapStep ? box.height * 0.32 : 0)}
              gesture={gesture}
              reduced={reduced}
              mirrored={box.x > width * 0.68}
            />
            {gesture === 'zoom' && (
              <GuideHand
                key={'left' + iteration}
                x={box.x + box.width / 2}
                y={box.y + box.height / 2}
                gesture="zoom"
                mirrored
                reduced={reduced}
              />
            )}
            {tapStep && example && (
              <Pressable
                accessible={false}
                onPress={tryTap}
                style={{
                  position: 'absolute',
                  left: box.x,
                  top: box.y,
                  width: box.width,
                  height: box.height,
                }}
              />
            )}
          </>
        )}
        <View style={[styles.card, { maxHeight: intro ? '90%' : '43%' }]}>
          <ScrollView key={step} contentContainerStyle={{ padding: 18, gap: 12 }} bounces={false}>
            <View style={styles.row}>
              <View style={styles.icon}>
                <Ionicons
                  name={intro ? 'map-outline' : 'hand-left-outline'}
                  size={22}
                  color="#00665B"
                />
              </View>
              <Text accessibilityRole="header" style={styles.title}>
                {intro ? t('mapTour.title') : label || t('tabs.map')}
              </Text>
              {!intro && (
                <Text style={styles.count}>
                  {index + 1} / {steps.length}
                </Text>
              )}
            </View>
            {!intro && (
              <View style={styles.row}>
                {steps.map((k, i) => (
                  <View
                    key={k}
                    style={{
                      flex: 1,
                      height: 4,
                      borderRadius: 3,
                      backgroundColor: i <= index ? '#008478' : '#DBE7ED',
                    }}
                  />
                ))}
              </View>
            )}
            <Text accessibilityLiveRegion="polite" style={styles.copy}>
              {t(intro ? 'mapTour.intro' : 'mapTour.' + step)}
            </Text>
            {tapStep && !intro && example && box && control(t('mapTour.practice'), tryTap, true)}
            <View style={[styles.row, { flexWrap: 'wrap' }]}>
              {control(t('onboarding.skip'), close)}
              {!intro && index > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.back')}
                  onPress={() => go(index - 1)}
                  style={styles.secondary}
                >
                  <Ionicons name="arrow-back" size={21} color="#164360" />
                </Pressable>
              )}
              {!intro && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('mapTour.replay')}
                  onPress={() => go(index)}
                  style={styles.secondary}
                >
                  <Ionicons name="refresh" size={21} color="#164360" />
                </Pressable>
              )}
              {control(
                intro ? t('common.ok') : last ? t('common.done') : t('common.next'),
                intro ? play : last ? close : () => go(index + 1),
                true,
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', paddingHorizontal: 14 },
  ring: {
    position: 'absolute',
    borderRadius: 18,
    borderWidth: 3,
    borderColor: '#FFCF55',
    backgroundColor: '#FFCF551A',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    width: '100%',
    maxWidth: 424,
    elevation: 14,
    shadowColor: '#061D36',
    shadowOpacity: 0.23,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#D8F6EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#102D49', fontSize: 19, fontWeight: '800', flex: 1 },
  count: { color: '#405A73', fontWeight: '700' },
  copy: { fontSize: 16, color: '#25425B', lineHeight: 24 },
  button: {
    minHeight: 46,
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: '#EFF4F7',
  },
  primary: { backgroundColor: '#075B65' },
  secondary: {
    minHeight: 46,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF4F7',
    borderRadius: 14,
  },
});
