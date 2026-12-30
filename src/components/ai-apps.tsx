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

import type { Goal } from '@/goals/goals';
import {
  type AiApp,
  type AiChange,
  disconnect,
  isNotSetUp,
  listApps,
  listChanges,
  setCanChange,
  setCanDelete,
} from '@/sync/ai-apps';
import { useTheme } from '@/theme/tokens';

import { AiChanges } from './ai-changes';
import { ActionButton } from './goal-menu';

interface SwitchProps {
  testID: string;
  value: boolean;
  onChange(value: boolean): void;
}

/** The choice between an AI that only reads and one that also changes. */
export function ChangeSwitch(props: SwitchProps) {
  return (
    <Choice
      label="Let it make changes"
      hint="It is told to add or edit only when you ask."
      {...props}
    />
  );
}

/** Something to turn on or off, and what that means. */
export function Choice({
  testID,
  label,
  hint,
  value,
  onChange,
}: SwitchProps & { label: string; hint: string }) {
  const theme = useTheme();
  const on = theme.history.some.fill;
  return (
    <View style={styles.choice}>
      <View style={styles.choiceWords}>
        <Text style={[styles.choiceText, { color: theme.textPrimary }]}>
          {label}
        </Text>
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          {hint}
        </Text>
      </View>
      <Switch
        testID={testID}
        accessibilityLabel={label}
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
  goals,
  onUndo,
  onBack,
}: {
  client: SupabaseClient;
  /** What to paste into an AI app. */
  address: string;
  goals: readonly Goal[];
  /** Resolves to a message for the person, or null when it worked. */
  onUndo(changes: readonly AiChange[]): Promise<string | null>;
  onBack(): void;
}) {
  const theme = useTheme();
  const [apps, setApps] = useState<AiApp[] | null>(null);
  const [changes, setChanges] = useState<AiChange[]>([]);
  const [showChanges, setShowChanges] = useState(false);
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
  useEffect(() => {
    // The apps can still be managed without it.
    listChanges(client).then(setChanges, (error: unknown) =>
      console.warn('Could not load changes by AI apps', error),
    );
  }, [client]);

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

  if (showChanges) {
    return (
      <AiChanges
        changes={changes}
        goals={goals}
        nameOf={(id) => apps?.find((app) => app.id === id)?.name ?? 'An AI app'}
        onUndo={async (change) => {
          const message = await onUndo([change]);
          if (!message) {
            setChanges((list) => list.filter(({ id }) => id !== change.id));
          }
          return message;
        }}
        onBack={() => setShowChanges(false)}
      />
    );
  }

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
          Connect Claude or ChatGPT to talk through your goals. You choose what
          each one may do.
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
                  run(async () => {
                    // Allowing changes again later does not bring it along.
                    if (app.canDelete)
                      await setCanDelete(client, app.id, false);
                    await setCanChange(client, app.id, value);
                  }, 'Could not save that. Try again.')
                }
              />
              {app.canChange ? (
                <Choice
                  testID={`ai-delete-${app.id}`}
                  label="Let it delete goals"
                  hint="It is told to ask you first. You can undo it for 30 days."
                  value={app.canDelete}
                  onChange={(value) =>
                    run(
                      () => setCanDelete(client, app.id, value),
                      'Could not save that. Try again.',
                    )
                  }
                />
              ) : null}
            </View>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.words}>
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          In your AI app’s settings, find Connectors and add a custom one. Name
          it Juggle, and paste this address:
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
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          It then brings you to Juggle to say yes.
        </Text>
      </View>
      <View style={styles.actions}>
        {changes.length > 0 ? (
          <ActionButton
            testID="ai-changes"
            label="Recent changes"
            onPress={() => setShowChanges(true)}
          />
        ) : null}
        <ActionButton testID="ai-back" label="Back" onPress={onBack} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  words: { gap: 6 },
  actions: { gap: 8 },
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
