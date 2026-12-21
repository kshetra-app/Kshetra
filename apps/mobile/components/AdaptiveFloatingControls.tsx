import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  useWindowDimensions,
  Animated,
  PanResponder,
  ScrollView,
  ActivityIndicator,
  type LayoutChangeEvent,
} from 'react-native';
import { Pressable } from './ControlTour';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { tapLight } from '../lib/haptics';
import {
  computeControlOrientation,
  type ControlOrientation,
} from '../lib/adaptiveControlMath';

export { computeControlOrientation, type ControlOrientation };

export interface AdaptiveFloatingControlsProps {
  guideRefs?: Partial<Record<'compare' | 'reset' | 'tilt', React.Ref<View>>>;
  frameSize?: { width: number; height: number };
  initialX?: number;
  initialY?: number;
  stateCode: string;
  selectedConstituency: any | null;
  mapCompareActive: boolean;
  focusedDistrict: string;
  is3DMode: boolean;
  locating: boolean;
  isImmersive: boolean;
  onOpenSearch: () => void;
  onOpenCompare: () => void;
  onReset: () => void;
  onToggle3D: () => void;
  onToggleDistrict: () => void;
  onOpenDelimitation: () => void;
  onLocateMe: () => void;
}

export default function AdaptiveFloatingControls({
  guideRefs,
  frameSize,
  initialX,
  initialY,
  stateCode,
  selectedConstituency,
  mapCompareActive,
  focusedDistrict,
  is3DMode,
  locating,
  isImmersive,
  onOpenSearch,
  onOpenCompare,
  onReset,
  onToggle3D,
  onToggleDistrict,
  onOpenDelimitation,
  onLocateMe,
}: AdaptiveFloatingControlsProps) {
  const { t } = useTranslation();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const width = Math.min(frameSize?.width ?? windowWidth, windowWidth);
  const height = Math.min(frameSize?.height ?? windowHeight, windowHeight);
  const top = Math.max(24, insets.top);
  const bottom = height - Math.max(8, height - windowHeight + insets.bottom);
  const right = width - insets.right - 10;
  const left = insets.left + 10;
  const defaultX = initialX ?? right - 62;
  const defaultY = initialY ?? top + 75;
  const pan = useRef(new Animated.ValueXY({ x: defaultX, y: defaultY })).current;
  const preferred = useRef<{ x: number; y: number } | null>(null);
  const currentPos = useRef({ x: defaultX, y: defaultY });
  const layout = useRef({ width: 62, height: 120 });
  const place = useCallback((x: number, y: number) => {
    const safe = {
      x: Math.max(left, Math.min(x, right - layout.current.width)),
      y: Math.max(top, Math.min(y, bottom - layout.current.height)),
    };
    currentPos.current = safe;
    pan.setValue(safe);
  }, [left, right, top, bottom, pan]);
  const reposition = useCallback(() => {
    place(preferred.current?.x ?? initialX ?? right - layout.current.width,
      preferred.current?.y ?? defaultY);
  }, [place, initialX, right, defaultY]);
  React.useLayoutEffect(reposition, [reposition]);
  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width && height) {
      layout.current = { width, height };
      reposition();
    }
  }, [reposition]);
  const [contentHeight, setContentHeight] = useState(0);
  const availableHeight = Math.max(48, bottom - top - 24);
  const scrollNeeded = contentHeight > availableHeight;
  const latest = useRef({ place, scrollNeeded });
  latest.current = { place, scrollNeeded };

  // Minimized / collapsed state to provide 100% unobstructed view when desired
  const [isMinimized, setIsMinimized] = useState(false);

  // Auto-minimize when a constituency popup is open so the popup card is completely unobstructed
  useEffect(() => {
    if (selectedConstituency != null) {
      setIsMinimized(true);
    } else {
      setIsMinimized(false);
    }
  }, [selectedConstituency != null]);

  const isResetVisible =
    isImmersive ||
    selectedConstituency != null ||
    mapCompareActive ||
    focusedDistrict !== '' ||
    stateCode !== 'IN' ||
    is3DMode;

  // Glowing pulse & blinking halo animations for Reset button
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const rippleScale = useRef(new Animated.Value(1)).current;
  const rippleOpacity = useRef(new Animated.Value(0.85)).current;
  const blinkAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isResetVisible) return;

    // Glowing border & background pulse
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: false,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 800,
          useNativeDriver: false,
        }),
      ])
    );

    // Glowing ripple halo expanding outward
    const rippleLoop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(rippleScale, {
            toValue: 1.55,
            duration: 1400,
            useNativeDriver: true,
          }),
          Animated.timing(rippleScale, {
            toValue: 1,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(rippleOpacity, {
            toValue: 0,
            duration: 1400,
            useNativeDriver: true,
          }),
          Animated.timing(rippleOpacity, {
            toValue: 0.85,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      ])
    );

    // Blinking icon intensity
    const blinkLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(blinkAnim, {
          toValue: 0.45,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(blinkAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ])
    );

    pulseLoop.start();
    rippleLoop.start();
    blinkLoop.start();

    return () => {
      pulseLoop.stop();
      rippleLoop.stop();
      blinkLoop.stop();
    };
  }, [isResetVisible, pulseAnim, rippleScale, rippleOpacity, blinkAnim]);

  // Zero-spring, 100% "stay put" PanResponder with true screen edge clamping
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 4 || (!latest.current.scrollNeeded && Math.abs(gestureState.dy) > 4);
      },
      onPanResponderGrant: () => {
        pan.setOffset({
          x: currentPos.current.x,
          y: currentPos.current.y,
        });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: (_, gestureState) => {
        pan.setValue({ x: gestureState.dx, y: gestureState.dy });
      },
      onPanResponderRelease: (_, gestureState) => {
        pan.flattenOffset();
        const rawX = currentPos.current.x + gestureState.dx;
        const rawY = currentPos.current.y + gestureState.dy;

        latest.current.place(rawX, rawY);
        preferred.current = currentPos.current;
      },
      onPanResponderTerminate: () => {
        pan.flattenOffset();
        latest.current.place(currentPos.current.x, currentPos.current.y);
      },
    })
  ).current;

  const handleResetPress = () => {
    tapLight();
    onReset();
  };

  const handleToggleMinimize = () => {
    tapLight();
    setIsMinimized((v) => !v);
  };

  // Interpolated animated styles for Glowing Reset button
  const animatedBorderColor = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['#F59E0B', '#FEF08A'],
  });

  const animatedBackgroundColor = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['#1E293B', '#451A03'],
  });

  const animatedBorderWidth = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1.5, 2.5],
  });

  if (isMinimized) {
    return (
      <Animated.View
        style={[
          styles.minimizedContainer,
          {
            transform: [{ translateX: pan.x }, { translateY: pan.y }],
          },
        ]}
        onLayout={handleLayout}
        {...panResponder.panHandlers}
      >
        <Pressable
          style={styles.minimizedButton}
          onPress={handleToggleMinimize}
          accessibilityLabel={t('mapExtended.expandControls', { defaultValue: 'Expand Controls' })}
        >
          <Ionicons name="apps" size={20} color="#FCD34D" />
          {isResetVisible && <View style={styles.minimizedResetDot} />}
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateX: pan.x }, { translateY: pan.y }],
        },
      ]}
      testID="map-floating-controls"
      onLayout={handleLayout}
      {...panResponder.panHandlers}
    >
      {/* Draggable Grip Handle & Minimize toggle */}
      <View style={styles.dragHandleContainer}>
        <Pressable
          style={styles.dragHandlePill}
          onPress={handleToggleMinimize}
          accessibilityLabel={t('mapExtended.minimizeControls', { defaultValue: 'Minimize Controls' })}
          hitSlop={8}
        >
          <View style={styles.dragHandleBar} />
        </Pressable>
      </View>

      {/* Floating Action Cluster - Transparent and Unobtrusive */}
      <ScrollView
        style={{ maxHeight: availableHeight, borderRadius: 28 }}
        onContentSizeChange={(_, nextHeight) => setContentHeight(nextHeight)}
        scrollEnabled={scrollNeeded}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.actionsWrapper}>
        {/* Search (State & AC View) */}
        {stateCode !== 'IN' && (
          <View style={styles.actionItem}>
            <Pressable
              style={styles.actionItemPressable}
              onPress={() => {
                tapLight();
                onOpenSearch();
              }}
              accessibilityRole="button"
              accessibilityLabel={t('common.search')}
            >
              <View style={[styles.actionButton, styles.searchButton]}>
                <Ionicons name="search" size={19} color="#60A5FA" />
              </View>
              <Text style={styles.actionButtonLabel} {...actionLabelLayout}>
                {t('common.search')}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Compare (State & AC View) */}
        {stateCode !== 'IN' && (
          <View style={styles.actionItem}>
            <Pressable ref={guideRefs?.compare} collapsable={false}
              style={styles.actionItemPressable}
              onPress={() => {
                tapLight();
                onOpenCompare();
              }}
              accessibilityRole="button"
              accessibilityLabel={t('common.compare', { defaultValue: 'Compare' })}
            >
              <View style={[styles.actionButton, styles.compareButton]}>
                <Ionicons name="git-compare" size={19} color="#A78BFA" />
              </View>
              <Text style={styles.actionButtonLabel} {...actionLabelLayout}>
                {t('common.compare', { defaultValue: 'Compare' })}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Reset (with Glowing Pulse & Blinking Halo) */}
        {isResetVisible && (
          <View style={styles.actionItem}>
            <Pressable ref={guideRefs?.reset} collapsable={false}
              style={styles.actionItemPressable}
              onPress={handleResetPress}
              accessibilityRole="button"
              accessibilityLabel={t('common.reset', { defaultValue: 'Reset' })}
            >
              <View style={styles.resetButtonWrapper}>
                {/* Outer Glowing Ripple Ring */}
                <Animated.View
                  style={[
                    styles.resetHaloRipple,
                    {
                      transform: [{ scale: rippleScale }],
                      opacity: rippleOpacity,
                    },
                  ]}
                  pointerEvents="none"
                />

                {/* Glowing Pulse Button */}
                <Animated.View
                  style={[
                    styles.actionButton,
                    styles.resetButton,
                    {
                      borderColor: animatedBorderColor,
                      backgroundColor: animatedBackgroundColor,
                      borderWidth: animatedBorderWidth,
                      elevation: 10,
                    },
                  ]}
                >
                  <Animated.View style={{ opacity: blinkAnim }}>
                    <Ionicons name="refresh" size={19} color="#FCD34D" />
                  </Animated.View>
                </Animated.View>
              </View>

              <Text style={[styles.actionButtonLabel, styles.resetLabel]} {...actionLabelLayout}>
                {t('common.reset', { defaultValue: 'Reset' })}
              </Text>
            </Pressable>
          </View>
        )}

        {/* 3D Mode Toggle (Matching original 3D View button) */}
        <View style={styles.actionItem}>
          <Pressable ref={guideRefs?.tilt} collapsable={false}
            style={styles.actionItemPressable}
            onPress={() => {
              tapLight();
              onToggle3D();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('mapExtended.mode3D', { defaultValue: '3D' })}
            accessibilityState={{ selected: is3DMode }}
          >
            <View style={[styles.actionButton, is3DMode && styles.activeButton]}>
              <Ionicons
                name={is3DMode ? 'cube' : 'cube-outline'}
                size={19}
                color={is3DMode ? '#FCD34D' : '#FFFFFF'}
              />
            </View>
            <Text
              style={[
                styles.actionButtonLabel,
                is3DMode && { color: '#FCD34D' },
              ]}
              {...actionLabelLayout}
            >
              {is3DMode
                ? t('mapExtended.view3DOn', { defaultValue: '3D on' })
                : t('mapExtended.view3D', { defaultValue: '3D View' })}
            </Text>
          </Pressable>
        </View>

        {/* District Focus Toggle (State View with selected AC) */}
        {stateCode !== 'IN' && selectedConstituency && (
          <View style={styles.actionItem}>
            <Pressable
              style={styles.actionItemPressable}
              onPress={() => {
                tapLight();
                onToggleDistrict();
              }}
              accessibilityRole="button"
              accessibilityLabel={t('mapExtended.district', { defaultValue: 'District' })}
            >
              <View style={[styles.actionButton, focusedDistrict !== '' && styles.activeButton]}>
                <Ionicons
                  name="business"
                  size={19}
                  color={focusedDistrict !== '' ? '#FCD34D' : '#FFFFFF'}
                />
              </View>
              <Text
                style={[
                  styles.actionButtonLabel,
                  focusedDistrict !== '' && { color: '#FCD34D' },
                ]}
                {...actionLabelLayout}
              >
                {t('mapExtended.district', { defaultValue: 'District' })}
              </Text>
            </Pressable>
          </View>
        )}

        {/* State seat comparison */}
        {stateCode !== 'IN' && (
          <View style={styles.actionItem}>
            <Pressable
              style={styles.actionItemPressable}
              onPress={() => {
                tapLight();
                onOpenDelimitation();
              }}
              accessibilityRole="button"
              accessibilityLabel={t('delimitationProposal.seats')}
            >
              <View style={styles.actionButton}>
                <Ionicons
                  name="layers"
                  size={19}
                  color="#FFFFFF"
                />
              </View>
              <Text
                style={styles.actionButtonLabel}
                {...actionLabelLayout}
              >
                {t('delimitationProposal.seats')}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Locate Me (Deep Crimson circle matching original Locate button) */}
        <View style={styles.actionItem}>
          <Pressable
            style={[styles.actionItemPressable, locating && styles.actionButtonDisabled]}
            onPress={() => {
              tapLight();
              onLocateMe();
            }}
            disabled={locating}
            accessibilityRole="button"
            accessibilityLabel={t('mapExtended.locate', { defaultValue: 'Locate' })}
          >
            <View style={[styles.actionButton, styles.locateButton]}>
              {locating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="navigate" size={19} color="#FFFFFF" />
              )}
            </View>
            <Text style={styles.actionButtonLabel} {...actionLabelLayout}>
              {t('mapExtended.locate', { defaultValue: 'Locate' })}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const actionLabelLayout = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.78,
} as const;

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 95,
    backgroundColor: 'transparent',
    alignItems: 'center',
    overflow: 'visible',
  },
  minimizedContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 95,
    overflow: 'visible',
  },
  minimizedButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderWidth: 2,
    borderColor: '#C5A059',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 8,
  },
  minimizedResetDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FCD34D',
    borderWidth: 1.5,
    borderColor: '#0F172A',
  },
  dragHandleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    paddingHorizontal: 8,
    marginBottom: 3,
  },
  dragHandlePill: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    paddingHorizontal: 6,
  },
  dragHandleBar: {
    width: 26,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(197, 160, 89, 0.8)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.4,
    shadowRadius: 2,
  },
  actionsWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'column',
    gap: 8,
    overflow: 'visible',
    paddingHorizontal: 6,
    paddingVertical: 7,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(197, 160, 89, 0.45)',
    backgroundColor: 'rgba(10, 10, 26, 0.98)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 7,
  },
  actionItem: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    overflow: 'visible',
  },
  actionItemPressable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButton: {
    backgroundColor: '#0F172A',
    borderRadius: 22,
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#C5A059',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.45,
    shadowRadius: 5,
    elevation: 6,
  },
  innerPressable: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  resetButtonWrapper: {
    position: 'relative',
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'visible',
  },
  resetHaloRipple: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#FCD34D',
  },
  searchButton: {
    borderColor: '#60A5FA',
  },
  compareButton: {
    borderColor: '#A78BFA',
  },
  resetButton: {
    borderColor: '#FCD34D',
  },
  activeButton: {
    backgroundColor: '#B45309',
    borderColor: '#FCD34D',
    borderWidth: 2,
  },
  locateButton: {
    backgroundColor: '#991B1B',
    borderColor: '#EF4444',
  },
  actionButtonDisabled: {
    opacity: 0.4,
  },
  actionButtonLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 2,
    textAlign: 'center',
    letterSpacing: 0.2,
    textShadowColor: 'rgba(0, 0, 0, 0.95)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  resetLabel: {
    alignSelf: 'stretch',
    color: '#FCD34D',
    fontWeight: '800',
  },
});
