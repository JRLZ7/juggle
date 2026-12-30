import { requireOptionalNativeModule } from 'expo';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { applyTicks, type Tick, widgetProps } from './next-steps';
import type { WidgetGoals } from './use-widget';

// Expo Go has no widgets, and loading them there would stop the app.
const widgets = requireOptionalNativeModule('ExpoWidgets')
  ? {
      ...(require('expo-widgets') as typeof import('expo-widgets')),
      nextStep: (
        require('./next-step-widget') as typeof import('./next-step-widget')
      ).default,
    }
  : null;

/** Keeps the widget up to date, and finishes the steps ticked on it. */
export function useWidget({ goals, ready, replace, saved }: WidgetGoals) {
  const latest = useRef(goals);
  latest.current = goals;
  // One at a time, so a tick is never read twice or written over.
  const queue = useRef<Promise<void>>(Promise.resolve());

  const refresh = useCallback(() => {
    if (!widgets) return;
    const run = async () => {
      const entries = await widgets.nextStep.getTimeline();
      const ticks = entries.flatMap(({ props }): Tick[] => props.ticks ?? []);
      let list = latest.current;
      if (ticks.length > 0) {
        list = applyTicks(list, ticks);
        replace((now) => applyTicks(now, ticks));
        // The widget is the only place they are, until this is done.
        await saved();
      }
      const now = new Date();
      widgets.nextStep.updateTimeline([
        { date: now, props: widgetProps(list, now) },
      ]);
    };
    queue.current = queue.current.then(run).catch((error) => {
      console.warn('Could not update the widget', error);
    });
  }, [replace, saved]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: every edit counts
  useEffect(() => {
    if (ready) refresh();
  }, [ready, goals, refresh]);

  useEffect(() => {
    if (!widgets || !ready) return;
    const active = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const ticked = widgets.addUserInteractionListener(refresh);
    return () => {
      active.remove();
      ticked.remove();
    };
  }, [ready, refresh]);
}
