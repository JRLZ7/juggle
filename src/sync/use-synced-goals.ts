import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { Goal } from '@/goals/goals';
import { localGoalStore } from '@/goals/storage';
import { canUndo, same, undoChange } from '@/goals/undo-change';
import { useGoals } from '@/goals/use-goals';

import { type AiChange, forgetChanges, listChanges } from './ai-apps';
import { signInWithGoogle, supabase, supabaseCloud } from './supabase';
import {
  type Device,
  hasUnsent,
  noSync,
  recordEdits,
  type SyncState,
  syncGoals,
} from './sync';

const STATE_KEY = 'juggle.sync.v1';
/** Edits are sent together once the person pauses. */
const EDIT_PAUSE_MS = 1500;
/** How often an open app looks for changes from other devices. */
const CHECK_MS = 60_000;
/** An older change by an AI is no news, but can still be taken back. */
const NEWS_MS = 24 * 60 * 60 * 1000;

export interface Account {
  /** Null while signed out. */
  email: string | null;
  signedIn: boolean;
  /** `waiting` means offline or failed: it tries again by itself. */
  status: 'syncing' | 'synced' | 'waiting';
  /** These resolve to a message for the person, or null when all is well. */
  signIn(): Promise<string | null>;
  signOut(): Promise<string | null>;
  deleteAccount(): Promise<string | null>;
  /** Takes back what AI apps did, and keeps what the person did since. */
  undo(changes: readonly AiChange[]): Promise<string | null>;
}

async function loadState(): Promise<SyncState> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(STATE_KEY)) ?? 'null');
    if (saved?.versions && saved.edits) return saved as SyncState;
  } catch {
    // Starting over is safe: goals are matched with the cloud by id.
  }
  return noSync();
}

/**
 * The person's goals, kept the same on every device they sign in on. Goals
 * always live on the device first, so it all works offline and signed out.
 */
export function useSyncedGoals() {
  const state = useRef<SyncState>(noSync());
  const [loaded, setLoaded] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Account['status']>('syncing');
  // Counts edits, to send them after a pause.
  const [edits, setEdits] = useState(0);
  // Counts the times the goals were swapped rather than edited.
  const [swaps, setSwaps] = useState(0);
  const [aiNews, setAiNews] = useState<AiChange[]>([]);

  const setState = useCallback((next: SyncState) => {
    state.current = next;
    AsyncStorage.setItem(STATE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const onEdit = useCallback(
    (before: readonly Goal[], after: readonly Goal[]) => {
      if (!supabase || state.current.userId === null) return;
      setState(recordEdits(state.current, before, after, new Date()));
      setEdits((count) => count + 1);
    },
    [setState],
  );
  const { receive, current, ...goals } = useGoals(localGoalStore, onEdit);

  useEffect(() => {
    loadState().then((saved) => {
      state.current = saved;
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Only a change of person matters here, not each refreshed session.
      setUser((now) =>
        now?.id === session?.user.id ? now : (session?.user ?? null),
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const device = useMemo<Device>(
    () => ({
      read: () => ({ goals: current(), state: state.current }),
      write: (list, next) => {
        if (list) receive(list);
        setState(next);
      },
    }),
    [current, receive, setState],
  );

  /** Notes what AI apps did to goals that just came in. */
  const lookForAiNews = useCallback(
    async (before: readonly Goal[]) => {
      const old = new Set(before);
      const came = current().filter((goal) => !old.has(goal));
      const here = new Set(current().map(({ id }) => id));
      const gone = before.filter(({ id }) => !here.has(id));
      if (!supabase || came.length + gone.length === 0) return;
      try {
        const news = (await listChanges(supabase)).filter(
          ({ goal, after, at }) =>
            Date.now() - at.getTime() < NEWS_MS &&
            (after
              ? came.some((now) => same(now, after))
              : gone.some(({ id }) => id === goal.id)),
        );
        if (news.length > 0) setAiNews(news);
      } catch (error) {
        console.warn('Could not look for changes by AI apps', error);
      }
    },
    [current],
  );

  const userId = user?.id ?? null;
  const on = loaded && goals.ready && userId !== null;
  // One sync at a time; a call during one gets the next.
  const running = useRef<Promise<boolean> | null>(null);
  /** Resolves to whether everything is in the cloud. */
  const sync = useCallback(async (): Promise<boolean> => {
    while (running.current) await running.current;
    if (!supabase || !on) return false;
    // Someone new: everything on this device joins their goals.
    if (state.current.userId !== userId) setState(noSync(userId));
    const cloud = supabaseCloud(supabase);
    const run = (async () => {
      // Looking for changes in the background does not flicker.
      setStatus((now) =>
        now === 'synced' && !hasUnsent(device.read()) ? now : 'syncing',
      );
      const before = current();
      try {
        await syncGoals(cloud, device);
        setStatus('synced');
        lookForAiNews(before);
        return !hasUnsent(device.read());
      } catch (error) {
        console.warn('Could not sync goals', error);
        setStatus('waiting');
        return false;
      } finally {
        running.current = null;
      }
    })();
    running.current = run;
    return run;
  }, [on, userId, device, setState, current, lookForAiNews]);

  // Now, whenever the app is looked at again, and once in a while.
  useEffect(() => {
    if (!on) return;
    sync();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') sync();
    }, CHECK_MS);
    const app = AppState.addEventListener('change', (next) => {
      if (Platform.OS !== 'web') {
        // Phones stop timers in the background, so sessions refresh here.
        if (next === 'active') supabase?.auth.startAutoRefresh();
        else supabase?.auth.stopAutoRefresh();
      }
      if (next === 'active') sync();
    });
    if (Platform.OS === 'web') window.addEventListener('online', sync);
    return () => {
      clearInterval(timer);
      app.remove();
      if (Platform.OS === 'web') window.removeEventListener('online', sync);
    };
  }, [on, sync]);

  useEffect(() => {
    if (!on || edits === 0) return;
    const timer = setTimeout(sync, EDIT_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [on, edits, sync]);

  const account: Account | null = supabase
    ? {
        email: user?.email ?? null,
        signedIn: user !== null,
        status,
        async signIn() {
          if (!supabase) return null;
          try {
            await signInWithGoogle(supabase);
            return null;
          } catch (error) {
            console.warn('Could not sign in', error);
            return 'Could not sign in. Check your connection and try again.';
          }
        },
        async signOut() {
          if (!supabase) return null;
          // The goals leave this device, so first they must all be safe.
          if (!(await sync())) {
            return 'Some changes are only on this device. Connect to the internet first, so nothing is lost.';
          }
          await supabase.auth.signOut({ scope: 'local' });
          setSwaps((count) => count + 1);
          device.write([], noSync());
          return null;
        },
        async deleteAccount() {
          if (!supabase) return null;
          while (running.current) await running.current;
          const { error } = await supabase.rpc('delete_account');
          if (error) {
            console.warn('Could not delete the account', error);
            return 'Could not delete your account. Check your connection and try again.';
          }
          // Goals on this device stay.
          await supabase.auth.signOut({ scope: 'local' });
          setState(noSync());
          return null;
        },
        async undo(changes) {
          const failed =
            'Could not undo that. Check your connection and try again.';
          // The change has to be here first, or it would come in afterwards.
          if (!supabase || !(await sync())) return failed;
          // Newest first, as each builds on the one before.
          const newest = [...changes].sort((a, b) => b.id - a.id);
          let left: readonly Goal[] = current();
          for (const change of newest) {
            if (!canUndo(left, change)) {
              return 'This goal changed since, so it stays as it is.';
            }
            left = undoChange(left, change);
          }
          goals.replace((list) => newest.reduce(undoChange, [...list]));
          try {
            if (!(await sync())) return null;
            await forgetChanges(supabase, changes);
          } catch (error) {
            // Undoing it twice does nothing, so it may stay in the list.
            console.warn('Could not clear the change', error);
          }
          return null;
        },
      }
    : null;

  return { ...goals, account, aiNews, swaps };
}
