import { useSyncExternalStore } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';

import type { TintName } from '@/goals/goals';

export interface Tint {
  /** A soft background, and the text on it. */
  fill: string;
  text: string;
  /** The outline of the goal's bubble, and its dot. */
  line: string;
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

/** A "#RRGGBB" color made see-through. */
export function withOpacity(hex: string, opacity: number): string {
  const alpha = Math.round(opacity * 255);
  return `${hex}${alpha.toString(16).padStart(2, '0')}`;
}

/** A color this share of the way from one "#RRGGBB" to another. */
export function mixColors(from: string, to: string, share: number): string {
  const channel = (at: number) => {
    const a = Number.parseInt(from.slice(at, at + 2), 16);
    const b = Number.parseInt(to.slice(at, at + 2), 16);
    return Math.round(a + (b - a) * share)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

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
    purple: { fill: '#EEEDFE', text: '#3C3489', line: '#6259CF' },
    teal: { fill: '#E1F5EE', text: '#085041', line: '#0F7A5F' },
    coral: { fill: '#FAECE7', text: '#712B13', line: '#BF4A22' },
    pink: { fill: '#FBEAF0', text: '#72243E', line: '#B83E6B' },
    blue: { fill: '#E6F1FB', text: '#0C447C', line: '#1F6FBF' },
    amber: { fill: '#FAEEDA', text: '#633806', line: '#94590D' },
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
    purple: { fill: '#3C3489', text: '#CECBF6', line: '#8983DB' },
    teal: { fill: '#085041', text: '#9FE1CB', line: '#4B9B87' },
    coral: { fill: '#712B13', text: '#F5C4B3', line: '#CF7759' },
    pink: { fill: '#72243E', text: '#F4C0D1', line: '#CA6E90' },
    blue: { fill: '#0C447C', text: '#B5D4F4', line: '#5793CF' },
    amber: { fill: '#633806', text: '#FAC775', line: '#AF824A' },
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
