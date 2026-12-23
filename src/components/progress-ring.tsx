import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

/** The outline's thickness as a share of the bubble. */
export const RING_SHARE = 0.036;
/** The unfinished part is the same color, this faint. */
export const TRACK_OPACITY = 0.24;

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
  /** 0 to 1. */
  progress: number;
}) {
  const width = size * RING_SHARE;
  // A pixel in from the edge, so rounding never shaves the circle flat.
  const radius = (size - width) / 2 - 1;
  const length = 2 * Math.PI * radius;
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
        <Circle {...circle} strokeOpacity={progress < 1 ? TRACK_OPACITY : 1} />
        {progress > 0 && progress < 1 ? (
          <Circle
            {...circle}
            strokeDasharray={[length * progress, length]}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
    </View>
  );
}
