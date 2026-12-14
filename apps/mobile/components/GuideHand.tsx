import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

function Skin() {
  return (
    <Defs>
      <LinearGradient id="skin" x1="0%" x2="100%" y1="0%" y2="12%">
        <Stop offset="0" stopColor="#cb7247" />
        <Stop offset=".22" stopColor="#f5aa72" />
        <Stop offset=".52" stopColor="#ffce98" />
        <Stop offset=".83" stopColor="#f4a56b" />
        <Stop offset="1" stopColor="#bb613e" />
      </LinearGradient>
    </Defs>
  );
}

function Finger({
  left,
  base,
  length,
  width,
  angle,
  bend,
  nail = false,
}: {
  left: number;
  base: number;
  length: number;
  width: number;
  angle: Animated.AnimatedInterpolation<string>;
  bend: Animated.AnimatedInterpolation<number>;
  nail?: boolean;
}) {
  // Double-height pivot keeps the joint anchored as the digit flexes.
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: left - width / 2,
        top: base - length,
        height: length * 2,
        width,
        transform: [{ rotate: angle }, { scaleY: bend }],
      }}
    >
      <Svg width={width} height={length + 7} viewBox="0 0 20 64" preserveAspectRatio="none">
        <Skin />
        <Path
          d="M1 63 Q0 47 1.6 32 L2 11 C2 -2 17 -2 18 10 L19 32 L19 63"
          fill="url(#skin)"
          stroke="#864630"
          strokeWidth={1.2}
        />
        {nail && (
          <Path
            d="M5 14 Q4 5 9 5 Q15 4 15 13 L14 16 Q10 18 5 16Z"
            fill="#ffe2c5"
            stroke="#dc9574"
            strokeWidth={0.8}
          />
        )}
        <Path
          d="M5 23 Q10 25 15 23 M6 26 Q10 27 13 26 M5 41 Q9 43 14 41"
          stroke="#bc6846"
          strokeOpacity={0.65}
          strokeWidth={1.15}
          fill="none"
          strokeLinecap="round"
        />
        <Path
          d="M5 8 Q8 3 12 6"
          fill="none"
          stroke="#fff4da"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
}

export default function GuideHand({
  x,
  y,
  gesture,
  reduced,
  mirrored = false,
  fromAbove = false,
  from,
}: {
  x: number;
  y: number;
  gesture: 'zoom' | 'drag' | 'tap' | 'scroll';
  reduced: boolean;
  mirrored?: boolean;
  fromAbove?: boolean;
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

  const zoom = gesture === 'zoom',
    drag = gesture === 'drag' || gesture === 'scroll';
  const frames = [0, 0.2, 0.31, 0.5, 0.62, 0.78, 0.94, 1];
  const tween = (outputRange: number[]) =>
    progress.interpolate({ inputRange: frames, outputRange });
  const rotate = (values: number[]) =>
    progress.interpolate({ inputRange: frames, outputRange: values.map((n) => n + 'deg') });
  const spread = [0, 0, 0.37, 1, 1, 0.5, 0, 0];
  const open = (a: number, b: number) => spread.map((t) => a + (b - a) * t);
  const press = drag ? [0, 1, 1, 1, 0.9, 1, 1, 0] : [0, 0.1, 1, 0, 0.05, 1, 0, 0];
  const flex = (a: number, b: number) => press.map((t) => a + (b - a) * t);
  const angle = zoom ? open(5, 46) : flex(-9, 0);
  const thumb = zoom ? open(-15, -76) : flex(-52, -36);
  const pulse = (second: boolean) => {
    const degrees = second ? thumb : angle;
    const lengths = second ? degrees.map(() => 44) : zoom ? degrees.map(() => 50) : flex(50, 41);
    const position = (i: number) => (degrees[i] * Math.PI) / 180;
    return (
      <Animated.View
        style={{
          position: 'absolute',
          left: -14,
          top: -14,
          width: 28,
          height: 28,
          borderRadius: 14,
          backgroundColor: '#15bea7',
          borderWidth: 2,
          borderColor: 'white',
          opacity: tween(
            zoom || drag
              ? [0.3, 0.9, 0.6, 0.85, 0.85, 0.55, 0.8, 0.35]
              : [0, 0.2, 0.95, 0, 0.2, 0.95, 0, 0],
          ),
          transform: [
            {
              translateX: tween(
                lengths.map((l, i) => l * Math.sin(position(i)) - (second ? 1 : 0)),
              ),
            },
            {
              translateY: tween(
                lengths.map((l, i) => (second ? 65 : 50) - l * Math.cos(position(i))),
              ),
            },
            { scale: tween([0.65, 0.8, 1, 1.45, 0.8, 1, 1.4, 0.85]) },
          ],
        }}
      />
    );
  };
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: 0,
        height: 0,
        transform: [
          {
            translateX: tween(
              zoom
                ? open(4, 4)
                : gesture === 'scroll'
                  ? open(0, 0)
                  : drag
                    ? [-48, -48, -13, 48, 48, 0, -48, -48]
                    : [from ? from.x - x : 26, 0, 0, 0, 0, 0, 0, 0],
            ),
          },
          {
            translateY: tween(
              gesture === 'scroll'
                ? [48, 48, 13, -48, -48, 0, 48, 48]
                : zoom
                  ? open(-12, -34)
                  : [from && !drag ? from.y - y : 12, -2, -9, -2, -2, -9, -2, -2],
            ),
          },
          { scaleX: mirrored ? -1 : 1 },
          { scaleY: fromAbove ? -1 : 1 },
        ],
      }}
    >
      {pulse(false)}
      {zoom && pulse(true)}
      <Finger
        left={-1}
        base={65}
        length={44}
        width={19}
        angle={rotate(thumb)}
        bend={tween(zoom ? open(1, 1) : flex(1, 0.94))}
        nail
      />
      <Finger
        left={0}
        base={50}
        length={50}
        width={16}
        angle={rotate(angle)}
        bend={tween(zoom ? open(1, 1) : flex(1, 0.82))}
        nail
      />
      {[0, 1, 2].map((i) => (
        <Finger
          key={i}
          left={14 + 12 * i}
          base={53 + i * 4}
          length={32 - i * 4}
          width={16 - i}
          angle={rotate(zoom ? open(12 + i * 4, 53 + i * 4) : flex(6 + i * 5, 12 + i * 6))}
          bend={tween(zoom ? open(0.96, 0.8) : flex(1, 0.78))}
        />
      ))}
      <View style={{ position: 'absolute', left: -14, top: 40 }}>
        <Svg width={64} height={66} viewBox="0 0 64 66">
          <Skin />
          <Path
            d="M7 8 Q14 2 22 8 Q29 3 36 11 Q44 8 49 15 Q59 14 59 23 C60 34 51 39 50 51 L14 51 Q13 42 5 34 Q0 29 1 22 L7 16"
            fill="url(#skin)"
          />
          <Path
            d="M1 25 Q1 32 8 38 L14 51 H50 Q51 44 55 38 Q60 31 59 22 M8 15 Q16 19 17 30"
            stroke="#a25436"
            fill="none"
            strokeWidth={1.4}
          />
          <Path
            d="M12 12 Q18 9 21 13 M26 13 Q32 10 35 15 M40 17 L46 19"
            stroke="#ffdfb4"
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
          />
          <Rect
            x={10}
            y={46}
            width={44}
            height={18}
            rx={5}
            fill="#103654"
            stroke="#fff"
            strokeWidth={1.5}
          />
          <Rect x={11} y={48} width={42} height={5} rx={2} fill="#2edac3" />
          <Rect x={44} y={55} width={5} height={5} rx={2.5} fill="#ffd469" />
        </Svg>
      </View>
    </Animated.View>
  );
}
