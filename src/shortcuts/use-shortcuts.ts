import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { type ActionId, actionFor, type FixedKey } from './actions';
import { useKeys } from './use-keys';

/** What each action or fixed key does here; missing ones do nothing. */
export type Handlers = Partial<
  Record<ActionId | FixedKey, (() => void) | undefined>
>;

const TYPING = 'input, textarea, select, [contenteditable="true"]';
const PRESSABLE = 'button, a, [role="button"], [role="tab"], [role="checkbox"]';
const DIALOG = '[role="dialog"][aria-modal="true"]';

/** Whether to mention keys here: on web, unless it is a touch screen. */
export function hasKeyboard(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(hover: hover)').matches)
  );
}

/** Whether the keyboard is typing into something. */
export function isTyping(): boolean {
  return Boolean(document.activeElement?.matches(TYPING));
}

/** Whether the field being typed in has anything in it. */
export function hasTyped(): boolean {
  const field = document.activeElement as HTMLInputElement | null;
  return isTyping() && Boolean(field?.value);
}

/** Leaves the field or button that has the keyboard, on web. */
export function leaveField() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  (document.activeElement as HTMLElement | null)?.blur?.();
}

/**
 * Runs actions from the keyboard on web. Only Escape works while typing (Tab
 * goes to the next field, as anywhere), and
 * nothing does while a dialog is open.
 */
export function useShortcuts(handlers: Handlers) {
  const keys = useKeys();
  const latest = useRef({ handlers, keys });
  latest.current = { handlers, keys };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      const { key } = event;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.isComposing || document.querySelector(DIALOG)) return;
      // Shift+Tab still moves through the page's buttons.
      if (key === 'Tab' && event.shiftKey) return;
      const arrow = key.startsWith('Arrow');
      if (event.repeat && !arrow) return;
      if (key !== 'Escape' && isTyping()) return;
      // Enter presses the button that has the keyboard.
      if (key === 'Enter' && document.activeElement?.matches(PRESSABLE)) return;
      const { handlers: now, keys: set } = latest.current;
      const name = actionFor(set, key) ?? (key as FixedKey);
      const run = now[name];
      if (!run) return;
      event.preventDefault();
      run();
    };
    // Text fields keep their keys from the document, except on the way in.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);
}
