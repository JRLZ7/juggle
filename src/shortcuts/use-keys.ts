import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { changedKeys, defaultKeys, type Keys, readKeys } from './actions';

const STORAGE_KEY = 'juggle.shortcuts.v2';

let keys: Keys = defaultKeys;
let loaded = false;
// A change made before the saved keys arrive wins over them.
let changed = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => keys;

function show(next: Keys) {
  keys = next;
  for (const listener of listeners) listener();
}

function load() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(STORAGE_KEY)
    .then((saved) => {
      if (!changed) show(readKeys(saved));
    })
    .catch(() => {});
}

/** Changes the keys and remembers them on this device. */
export function setKeys(next: Keys) {
  changed = true;
  show(next);
  // Only a preference: if it cannot be saved, it still holds for now.
  const saved = JSON.stringify(changedKeys(next));
  AsyncStorage.setItem(STORAGE_KEY, saved).catch(() => {});
}

/** The key of every action, as set on this device. */
export function useKeys(): Keys {
  useEffect(load, []);
  return useSyncExternalStore(subscribe, read, read);
}
