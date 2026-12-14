import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

export default function GuideHand({
  x,
  y,
  gesture,
  reduced,
  mirrored = false,
  from,
}: {
  x: number;
  y: number;
  gesture: 'zoom' | 'drag' | 'tap';
  reduced: boolean;
  mirrored?: boolean;
  from?: { x: number; y: number };
}) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) {
      progress.setValue(0.5);
      return;
    }
    const motion = Animated.timing(progress, {
      toValue: 1,
      duration: 3200,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [progress, reduced]);
  const tween = (values: number[]) =>
    progress.interpolate({ inputRange: [0, 0.2, 0.5, 0.62, 0.94, 1], outputRange: values });
  const dx =
    gesture === 'zoom'
      ? tween([26, 26, 70, 70, 26, 26])
      : gesture === 'drag'
        ? tween([-48, -48, 48, 48, -48, -48])
        : tween([from ? (from.x - x) * (mirrored ? -1 : 1) : 26, 0, 0, 0, 0, 0]);
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        transform: [
          { translateX: mirrored ? Animated.multiply(dx, -1) : dx },
          { translateY: gesture === 'tap' ? tween([from ? from.y - y : 34, 0, 0, 0, 0, 0]) : 0 },
        ],
      }}
    >
      <Animated.View
        style={{
          position: 'absolute',
          left: -15,
          top: -15,
          width: 30,
          height: 30,
          borderRadius: 15,
          backgroundColor: '#14b8a6',
          borderColor: 'white',
          borderWidth: 2,
          opacity: tween([0.2, 0.9, 0.32, 0.88, 0.4, 0.75]),
          transform: [{ scale: tween([0.8, 0.7, 1.65, 0.75, 1.45, 0.85]) }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: mirrored ? -41 : -24,
          top: -6,
          transform: [{ scaleX: mirrored ? -1 : 1 }],
        }}
      >
        <Svg width={65} height={84} viewBox="0 0 65 84">
          <Path
            d="M18 38V9C18 1 30 1 30 9V28C31 22 41 22 41 30C44 25 52 28 52 35C59 32 63 38 62 45L60 55Q59 61 54 68H24L5 46C-1 38 7 32 13 37L19 43Z"
            fill="#fff6df"
            stroke="#102948"
            strokeWidth={2.6}
            strokeLinejoin="round"
          />
          <Path
            d="M30 28V37M41 30V38M52 35V41"
            stroke="#9c6841"
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          <Rect
            x={21}
            y={65}
            width={36}
            height={14}
            rx={4}
            fill="#13c7b5"
            stroke="#102948"
            strokeWidth={2.5}
          />
        </Svg>
      </View>
    </Animated.View>
  );
}
