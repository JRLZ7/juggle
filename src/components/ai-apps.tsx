import type { SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import {
  type AiApp,
  disconnect,
  isNotSetUp,
  listApps,
  setCanChange,
} from '@/sync/ai-apps';
import { useTheme } from '@/theme/tokens';

import { ActionButton } from './goal-menu';

/** The choice between an AI that only reads and one that also changes. */
export function ChangeSwitch({
  testID,
  value,
  onChange,
}: {
  testID: string;
  value: boolean;
  onChange(value: boolean): void;
}) {
  const theme = useTheme();
  const on = theme.history.some.fill;
  return (
    <View style={styles.choice}>
      <View style={styles.choiceWords}>
        <Text style={[styles.choiceText, { color: theme.textPrimary }]}>
          Let it make changes
        </Text>
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          It is told to add or edit only when you ask.
        </Text>
      </View>
      <Switch
        testID={testID}
        accessibilityLabel="Let it make changes"
        value={value}
        onValueChange={onChange}
        trackColor={{ false: theme.textMuted, true: on }}
        thumbColor="#FFFFFF"
        {...Platform.select({ web: { activeThumbColor: '#FFFFFF' } as object })}
      />
    </View>
  );
}

/** The AI apps that reach the person's goals, and how to connect one. */
export function AiApps({
  client,
  address,
  onBack,
}: {
  client: SupabaseClient;
  /** What to paste into an AI app. */
  address: string;
  onBack(): void;
}) {
  const theme = useTheme();
  const [apps, setApps] = useState<AiApp[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setApps(await listApps(client));
    } catch (error) {
      console.warn('Could not load AI apps', error);
      setProblem(
        isNotSetUp(error)
          ? 'AI apps are not set up for this Juggle yet.'
          : 'Could not load your AI apps. Try again in a moment.',
      );
    }
  }, [client]);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (action: () => Promise<void>, failed: string) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch (error) {
      console.warn(failed, error);
      setProblem(failed);
    }
    // What is true now, whether or not that worked.
    await load();
    setBusy(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
    } catch {
      setProblem('Could not copy. Select the address instead.');
    }
  };

  return (
    <>
      <View style={styles.words}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: theme.textPrimary }]}
        >
          AI apps
        </Text>
        <Text style={[styles.about, { color: theme.textSecondary }]}>
          Connect Claude or ChatGPT to talk through your goals. They can never
          delete anything.
        </Text>
        {problem ? (
          <Text
            testID="ai-problem"
            accessibilityRole="alert"
            style={[styles.about, { color: theme.danger }]}
          >
            {problem}
          </Text>
        ) : null}
      </View>

      {apps && apps.length > 0 ? (
        <ScrollView style={styles.list} contentContainerStyle={styles.apps}>
          {apps.map((app) => (
            <View
              key={app.id}
              testID={`ai-app-${app.id}`}
              style={[styles.app, { borderColor: theme.border }]}
            >
              <View style={styles.appTop}>
                <Text
                  numberOfLines={1}
                  style={[styles.name, { color: theme.textPrimary }]}
                >
                  {app.name}
                </Text>
                <Pressable
                  testID={`ai-disconnect-${app.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Disconnect ${app.name}`}
                  hitSlop={12}
                  onPress={() =>
                    run(
                      () => disconnect(client, app.id),
                      `Could not fully disconnect ${app.name}. Try again.`,
                    )
                  }
                >
                  <Text style={[styles.link, { color: theme.textSecondary }]}>
                    Disconnect
                  </Text>
                </Pressable>
              </View>
              <ChangeSwitch
                testID={`ai-change-${app.id}`}
                value={app.canChange}
                onChange={(value) =>
                  run(
                    () => setCanChange(client, app.id, value),
                    'Could not save that. Try again.',
                  )
                }
              />
            </View>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.words}>
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          In your AI app, add a custom connector with this address:
        </Text>
        <View style={[styles.address, { backgroundColor: theme.surfaceMuted }]}>
          <Text
            testID="ai-address"
            selectable
            style={[styles.addressText, { color: theme.textPrimary }]}
          >
            {address}
          </Text>
          {Platform.OS === 'web' ? (
            <Pressable
              testID="ai-copy"
              accessibilityRole="button"
              hitSlop={12}
              onPress={copy}
            >
              <Text style={[styles.link, { color: theme.textPrimary }]}>
                {copied ? 'Copied' : 'Copy'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <ActionButton testID="ai-back" label="Back" onPress={onBack} />
    </>
  );
}

const styles = StyleSheet.create({
  words: { gap: 6 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  about: { fontSize: 15, lineHeight: 21 },
  hint: { fontSize: 13, lineHeight: 18 },
  list: { maxHeight: 260, flexGrow: 0 },
  apps: { gap: 10 },
  app: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  appTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '600' },
  link: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  choiceWords: { flex: 1, gap: 2 },
  choiceText: { fontSize: 15, lineHeight: 21 },
  address: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  addressText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 18,
    // The address has no spaces to break at.
    ...Platform.select({ web: { wordBreak: 'break-all' } as object }),
  },
});
