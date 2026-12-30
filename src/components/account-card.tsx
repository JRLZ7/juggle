import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Goal } from '@/goals/goals';
import { AI_ADDRESS, supabase } from '@/sync/supabase';
import type { Account } from '@/sync/use-synced-goals';
import { useTheme } from '@/theme/tokens';

import { AiApps } from './ai-apps';
import { ActionButton } from './goal-menu';
import { GoogleButton } from './google-button';
import { PrivacyLink } from './privacy-link';
import { QuietButton } from './quiet-button';

const STATUS = {
  syncing: { icon: 'refresh-cw', text: 'Syncing' },
  synced: { icon: 'cloud', text: 'Synced' },
  waiting: { icon: 'cloud-off', text: 'Waiting to sync' },
} as const;

/** The quiet line at the end of Today that leads to syncing. */
export function AccountButton({
  account,
  onPress,
}: {
  account: Account;
  onPress(): void;
}) {
  const { icon, text } = account.signedIn
    ? STATUS[account.status]
    : { icon: 'cloud' as const, text: 'Sync your goals' };
  return (
    <QuietButton
      testID="account-open"
      icon={icon}
      text={text}
      onPress={onPress}
    />
  );
}

/** Signs in to sync, or shows how syncing is going and signs out. */
export function AccountCard({
  account,
  goals,
  open,
  startAtAi = false,
  onClose,
}: {
  account: Account;
  goals: readonly Goal[];
  open: boolean;
  /** Opens on the AI apps. */
  startAtAi?: boolean;
  onClose(): void;
}) {
  return (
    <Modal
      transparent
      visible={open}
      animationType="fade"
      onRequestClose={onClose}
    >
      {open ? (
        <Card
          account={account}
          goals={goals}
          startAtAi={startAtAi}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function Card({
  account,
  goals,
  startAtAi,
  onClose,
}: {
  account: Account;
  goals: readonly Goal[];
  startAtAi: boolean;
  onClose(): void;
}) {
  const theme = useTheme();
  const [deleting, setDeleting] = useState(false);
  const [showAi, setShowAi] = useState(startAtAi);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (
    action: () => Promise<string | null>,
    closes: boolean,
  ): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const message = await action();
    setBusy(false);
    setProblem(message);
    if (!message && closes) onClose();
  };

  const [title, about] = deleting
    ? [
        'Delete your account?',
        'This deletes your account and every goal saved online, for good. The goals on this device stay.',
      ]
    : account.signedIn
      ? [
          STATUS[account.status].text,
          account.status === 'waiting'
            ? 'Your changes are saved on this device and sync when you are back online.'
            : 'Your goals are the same on every device you sign in on.',
        ]
      : [
          'Sync your goals',
          'See the same goals on your phone and your laptop. The ones on this device come along.',
        ];

  return (
    <View style={styles.overlay}>
      <Pressable
        testID="account-backdrop"
        accessibilityLabel="Close"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, styles.backdrop]}
      />
      <View
        testID="account-card"
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {showAi && account.signedIn && supabase && AI_ADDRESS ? (
          <AiApps
            client={supabase}
            address={AI_ADDRESS}
            goals={goals}
            onUndo={account.undo}
            onBack={() => setShowAi(false)}
          />
        ) : (
          <>
            <View style={styles.words}>
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: theme.textPrimary }]}
              >
                {title}
              </Text>
              {account.email && !deleting ? (
                <Text
                  numberOfLines={1}
                  style={[styles.about, { color: theme.textPrimary }]}
                >
                  {account.email}
                </Text>
              ) : null}
              <Text style={[styles.about, { color: theme.textSecondary }]}>
                {about}
              </Text>
              {problem ? (
                <Text
                  testID="account-problem"
                  accessibilityRole="alert"
                  style={[styles.about, { color: theme.danger }]}
                >
                  {problem}
                </Text>
              ) : null}
            </View>

            <View style={[styles.actions, busy && styles.busy]}>
              {deleting ? (
                <>
                  <ActionButton
                    testID="account-delete-confirm"
                    label="Delete"
                    danger
                    onPress={() => run(account.deleteAccount, true)}
                  />
                  <ActionButton
                    testID="account-delete-cancel"
                    label="Cancel"
                    onPress={() => {
                      setProblem(null);
                      setDeleting(false);
                    }}
                  />
                </>
              ) : account.signedIn ? (
                <>
                  <ActionButton
                    testID="account-ai"
                    label="AI apps"
                    onPress={() => {
                      setProblem(null);
                      setShowAi(true);
                    }}
                  />
                  <ActionButton
                    testID="account-sign-out"
                    label="Sign out"
                    onPress={() => run(account.signOut, true)}
                  />
                  <Text style={[styles.hint, { color: theme.textMuted }]}>
                    Signing out takes your goals off this device. They stay in
                    your account.
                  </Text>
                  <PrivacyLink onPress={onClose} />
                  <Pressable
                    testID="account-delete"
                    accessibilityRole="button"
                    onPress={() => {
                      setProblem(null);
                      setDeleting(true);
                    }}
                    style={styles.quiet}
                  >
                    <Text style={[styles.quietText, { color: theme.danger }]}>
                      Delete my account and data
                    </Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <GoogleButton
                    testID="account-google"
                    onPress={() => run(account.signIn, false)}
                  />
                  <ActionButton
                    testID="account-not-now"
                    label="Not now"
                    onPress={onClose}
                  />
                  <PrivacyLink onPress={onClose} />
                </>
              )}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 18,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18)',
  },
  words: {
    gap: 6,
  },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
  },
  about: {
    fontSize: 15,
    lineHeight: 21,
  },
  actions: {
    gap: 8,
  },
  busy: {
    opacity: 0.5,
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  quiet: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
