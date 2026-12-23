import { useSyncExternalStore } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';

import type { TintName } from '@/goals/goals';

export interface Tint {
  /** A soft background, and the text on it. */
  fill: string;
  text: string;
  /** The goal's bubble and its dot, the same in light and dark. */
  bold: string;
}

/** A history block's color, and its number on top. */
export interface BlockColor {
  fill: string;
  text: string;
}

/**
 * History blocks look the same on every goal, whatever its own color. The
 * greens are shared by light and dark.
 */
export interface HistoryColors {
  /** A day that passed with nothing finished. */
  none: BlockColor;
  some: BlockColor;
  many: BlockColor;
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

/** Text on a bubble. Each bold color is dark enough for it to be read. */
export const ON_BOLD = '#FFFFFF';

const bold: Record<TintName, string> = {
  purple: '#6259CF',
  teal: '#0F7A5F',
  coral: '#BF4A22',
  pink: '#B83E6B',
  blue: '#1F6FBF',
  amber: '#94590D',
};

const historyGreens = {
  some: { fill: '#4CAF6B', text: '#0B2A16' },
  many: { fill: '#1B6E3A', text: '#FFFFFF' },
};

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
    ...historyGreens,
    none: { fill: '#E0E0DD', text: '#5F5F64' },
    tenUp: { fill: '#F2B705', text: '#4A3200' },
  },
  tints: {
    purple: { fill: '#EEEDFE', text: '#3C3489', bold: bold.purple },
    teal: { fill: '#E1F5EE', text: '#085041', bold: bold.teal },
    coral: { fill: '#FAECE7', text: '#712B13', bold: bold.coral },
    pink: { fill: '#FBEAF0', text: '#72243E', bold: bold.pink },
    blue: { fill: '#E6F1FB', text: '#0C447C', bold: bold.blue },
    amber: { fill: '#FAEEDA', text: '#633806', bold: bold.amber },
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
    ...historyGreens,
    none: { fill: '#303034', text: '#A8A8AE' },
    tenUp: { fill: '#F7C948', text: '#3D2A00' },
  },
  tints: {
    purple: { fill: '#3C3489', text: '#CECBF6', bold: bold.purple },
    teal: { fill: '#085041', text: '#9FE1CB', bold: bold.teal },
    coral: { fill: '#712B13', text: '#F5C4B3', bold: bold.coral },
    pink: { fill: '#72243E', text: '#F4C0D1', bold: bold.pink },
    blue: { fill: '#0C447C', text: '#B5D4F4', bold: bold.blue },
    amber: { fill: '#633806', text: '#FAC775', bold: bold.amber },
  },
};

/** Light or dark whatever the device says; null follows the device. */
export type ForcedScheme = 'light' | 'dark' | null;

let forcedScheme: ForcedScheme = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Forces a color scheme until the app reloads. */
export function forceScheme(scheme: ForcedScheme) {
  forcedScheme = scheme;
  // Keeps the keyboard in step. The web has no such call.
  if (Platform.OS !== 'web') Appearance.setColorScheme(scheme ?? 'auto');
  for (const listener of listeners) listener();
}

export function useForcedScheme(): ForcedScheme {
  const read = () => forcedScheme;
  return useSyncExternalStore(subscribe, read, read);
}

export function useTheme(): Theme {
  const device = useColorScheme();
  return (useForcedScheme() ?? device) === 'dark' ? darkTheme : lightTheme;
}

/** Shared spacing and sizing, so screens line up with each other. */
export const layout = {
  maxContentWidth: 520,
  screenPadding: 20,
} as const;
