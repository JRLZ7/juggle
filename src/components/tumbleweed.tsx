import { StyleSheet, View } from 'react-native';

const BALL = 64;
const LINE = 1.5;

/** Loops of the ball: size, squash, turn, and how far off center. */
const TWIGS = [
  { size: 60, squash: 0.94, turn: 10, x: 0, y: 0 },
  { size: 56, squash: 0.62, turn: 25, x: 1, y: -1 },
  { size: 57, squash: 0.55, turn: 80, x: -1, y: 1 },
  { size: 55, squash: 0.6, turn: 135, x: 1, y: 2 },
  { size: 44, squash: 0.72, turn: 50, x: -5, y: -4 },
  { size: 42, squash: 0.66, turn: 160, x: 5, y: 5 },
  { size: 30, squash: 0.8, turn: 110, x: 3, y: -5 },
  { size: 22, squash: 0.7, turn: 20, x: -4, y: 5 },
] as const;

/** Gusts behind it: length, and height above the ground. */
const GUSTS = [
  { length: 18, up: 44, left: 6 },
  { length: 26, up: 29, left: 0 },
  { length: 14, up: 14, left: 10 },
] as const;

/** A tumbleweed blowing past: nothing to see here. */
export function Tumbleweed({ color }: { color: string }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={styles.scene}
    >
      {GUSTS.map(({ length, up, left }) => (
        <View
          key={up}
          style={[
            styles.line,
            { width: length, bottom: up, left, backgroundColor: color },
          ]}
        />
      ))}
      <View style={styles.ball}>
        {TWIGS.map(({ size, squash, turn, x, y }) => (
          <View
            key={`${size}-${turn}`}
            style={[
              styles.twig,
              {
                width: size,
                height: size * squash,
                borderRadius: size / 2,
                left: (BALL - size) / 2 + x,
                top: (BALL - size * squash) / 2 + y,
                borderColor: color,
                transform: [{ rotate: `${turn}deg` }],
              },
            ]}
          />
        ))}
      </View>
      <View style={[styles.line, styles.ground, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    width: 128,
    // The ball's widest loops end just short of its box, on the ground.
    height: BALL - 1,
  },
  ball: {
    position: 'absolute',
    left: 40,
    top: 0,
    width: BALL,
    height: BALL,
  },
  twig: {
    position: 'absolute',
    borderWidth: LINE,
  },
  line: {
    position: 'absolute',
    height: LINE,
    borderRadius: LINE / 2,
    opacity: 0.6,
  },
  ground: {
    left: 20,
    right: 0,
    bottom: 0,
  },
});
