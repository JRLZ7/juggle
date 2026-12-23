import { useColorScheme } from 'react-native';

import type { TintName } from '@/goals/goals';

export interface Tint {
  fill: string;
  text: string;
}

/** A history block's color, and its number on top. */
export interface BlockColor {
  fill: string;
  text: string;
}

/** History blocks look the same on every goal, whatever its own color. */
export interface HistoryColors {
  /** A day that passed with nothing finished. */
  none: BlockColor;
  one: BlockColor;
  two: BlockColor;
  threeUp: BlockColor;
  tenUp: BlockColor;
}

export interface Theme {
  dark: boolean;
  background: string;
  surface: string;
  surfaceMuted: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  primaryFill: string;
  onPrimary: string;
  danger: string;
  history: HistoryColors;
  tints: Record<TintName, Tint>;
}

export const lightTheme: Theme = {
  dark: false,
  background: '#F7F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F1EF',
  textPrimary: '#1D1D1F',
  textSecondary: '#5F5F64',
  textMuted: '#9B9BA1',
  border: 'rgba(0, 0, 0, 0.1)',
  primaryFill: '#1D1D1F',
  onPrimary: '#FFFFFF',
  danger: '#B42318',
  history: {
    none: { fill: '#EBEBE9', text: '#5F5F64' },
    one: { fill: '#A3DDB0', text: '#12351F' },
    two: { fill: '#4CAF6B', text: '#0B2A16' },
    threeUp: { fill: '#1B6E3A', text: '#FFFFFF' },
    tenUp: { fill: '#F2B705', text: '#4A3200' },
  },
  tints: {
    purple: { fill: '#EEEDFE', text: '#3C3489' },
    teal: { fill: '#E1F5EE', text: '#085041' },
    coral: { fill: '#FAECE7', text: '#712B13' },
    pink: { fill: '#FBEAF0', text: '#72243E' },
    blue: { fill: '#E6F1FB', text: '#0C447C' },
    amber: { fill: '#FAEEDA', text: '#633806' },
  },
};

export const darkTheme: Theme = {
  dark: true,
  background: '#121214',
  surface: '#1C1C1F',
  surfaceMuted: '#26262A',
  textPrimary: '#F2F2F3',
  textSecondary: '#A8A8AE',
  textMuted: '#707077',
  border: 'rgba(255, 255, 255, 0.12)',
  primaryFill: '#F2F2F3',
  onPrimary: '#121214',
  danger: '#FF8A80',
  history: {
    none: { fill: '#303034', text: '#A8A8AE' },
    one: { fill: '#24603A', text: '#D8F5E0' },
    two: { fill: '#379A58', text: '#06180D' },
    threeUp: { fill: '#7BE597', text: '#0A2413' },
    tenUp: { fill: '#F7C948', text: '#3D2A00' },
  },
  tints: {
    purple: { fill: '#3C3489', text: '#CECBF6' },
    teal: { fill: '#085041', text: '#9FE1CB' },
    coral: { fill: '#712B13', text: '#F5C4B3' },
    pink: { fill: '#72243E', text: '#F4C0D1' },
    blue: { fill: '#0C447C', text: '#B5D4F4' },
    amber: { fill: '#633806', text: '#FAC775' },
  },
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}

/** Shared spacing and sizing, so screens line up with each other. */
export const layout = {
  maxContentWidth: 520,
  screenPadding: 20,
} as const;
