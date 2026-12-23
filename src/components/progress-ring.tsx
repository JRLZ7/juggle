import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

/**
 * The outline before any of it is filled in: its thickness as a share of the
 * bubble, and how strong its color is. A goal with nothing planned today
 * (`progress` is null) has a thin one, so it does not look like one that has
 * not been started.
 */
export function ringLook(progress: number | null): {
  share: number;
  opacity: number;
} {
  if (progress === null) return { share: 0.016, opacity: 0.45 };
  return { share: 0.036, opacity: progress < 1 ? 0.24 : 1 };
}

/**
 * A bubble's circle and its outline, which fills clockwise from the top as
 * the goal's steps for today are finished.
 */
export function ProgressRing({
  size,
  color,
  fill,
  progress,
}: {
  size: number;
  /** The outline. */
  color: string;
  /** Inside the outline. */
  fill: string;
  progress: number | null;
}) {
  const { share, opacity } = ringLook(progress);
  const width = size * share;
  // A pixel in from the edge, so rounding never shaves the circle flat.
  const radius = (size - width) / 2 - 1;
  const length = 2 * Math.PI * radius;
  const done = progress ?? 0;
  const circle = {
    cx: size / 2,
    cy: size / 2,
    r: radius,
    stroke: color,
    strokeWidth: width,
    fill: 'none',
  };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size}>
        {/* Reaches under the outline, so its pale part is one even shade. */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius + width / 2 - 0.5}
          fill={fill}
        />
        <Circle {...circle} strokeOpacity={opacity} />
        {done > 0 && done < 1 ? (
          <Circle
            {...circle}
            strokeDasharray={[length * done, length]}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
    </View>
  );
}
