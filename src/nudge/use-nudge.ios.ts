import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { Goal } from '@/goals/goals';

import { NO_NUDGE, type NudgeTime, nudgesFor, readNudge } from './nudges';
import type { NudgeSetting } from './use-nudge';

const NUDGE_KEY = 'juggle.nudge.v1';
/** Edits often come in a row, and the last one counts. */
const PAUSE_MS = 1000;

/** Keeps the coming mornings' notifications in step with the goals. */
export function useNudge(
  goals: readonly Goal[],
  ready: boolean,
): NudgeSetting | null {
  const [time, setTime] = useState<NudgeTime | null>(null);
  const [opened, setOpened] = useState(0);
  // One at a time, or an older plan could be added to a newer one.
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    AsyncStorage.getItem(NUDGE_KEY)
      .catch(() => null)
      .then((saved) => setTime((now) => now ?? readNudge(saved)));
    const active = AppState.addEventListener('change', (state) => {
      if (state === 'active') setOpened((count) => count + 1);
    });
    return () => active.remove();
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new day counts
  useEffect(() => {
    if (!ready || !time) return;
    const plan = async () => {
      await Notifications.cancelAllScheduledNotificationsAsync();
      for (const { at, title, body } of nudgesFor(goals, time, new Date())) {
        await Notifications.scheduleNotificationAsync({
          content: { title, body, sound: true },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: at,
          },
        });
      }
    };
    const timer = setTimeout(() => {
      queue.current = queue.current.then(plan).catch((error) => {
        console.warn('Could not plan the morning nudge', error);
      });
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [goals, ready, time, opened]);

  const change = useCallback(async (next: NudgeTime) => {
    if (next.on) {
      const { granted } = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      });
      if (!granted) return false;
    }
    setTime(next);
    AsyncStorage.setItem(NUDGE_KEY, JSON.stringify(next)).catch(() => {});
    return true;
  }, []);

  return useMemo(() => ({ time: time ?? NO_NUDGE, change }), [time, change]);
}
