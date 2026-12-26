import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Account } from '@/sync/use-synced-goals';
import { useTheme } from '@/theme/tokens';

import { ActionButton } from './goal-menu';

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
  const theme = useTheme();
  const { icon, text } = account.signedIn
    ? STATUS[account.status]
    : { icon: 'cloud' as const, text: 'Sync your goals' };
  return (
    <Pressable
      testID="account-open"
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed, hovered }) => [
        styles.button,
        (pressed || hovered) && { opacity: 0.7 },
      ]}
    >
      <Feather name={icon} size={15} color={theme.textSecondary} />
      <Text style={[styles.buttonText, { color: theme.textSecondary }]}>
        {text}
      </Text>
    </Pressable>
  );
}

/** Signs in to sync, or shows how syncing is going and signs out. */
export function AccountCard({
  account,
  open,
  onClose,
}: {
  account: Account;
  open: boolean;
  onClose(): void;
}) {
  return (
    <Modal
      transparent
      visible={open}
      animationType="fade"
      onRequestClose={onClose}
    >
      {open ? <Card account={account} onClose={onClose} /> : null}
    </Modal>
  );
}

function Card({ account, onClose }: { account: Account; onClose(): void }) {
  const theme = useTheme();
  const [deleting, setDeleting] = useState(false);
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
                testID="account-sign-out"
                label="Sign out"
                onPress={() => run(account.signOut, true)}
              />
              <Text style={[styles.hint, { color: theme.textMuted }]}>
                Signing out takes your goals off this device. They stay in your
                account.
              </Text>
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
              <Pressable
                testID="account-google"
                accessibilityRole="button"
                onPress={() => run(account.signIn, false)}
                style={({ pressed }) => [
                  styles.google,
                  {
                    backgroundColor: theme.primaryFill,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="logo-google"
                  size={17}
                  color={theme.onPrimary}
                />
                <Text style={[styles.googleText, { color: theme.onPrimary }]}>
                  Continue with Google
                </Text>
              </Pressable>
              <ActionButton
                testID="account-not-now"
                label="Not now"
                onPress={onClose}
              />
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  buttonText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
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
  google: {
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleText: {
    fontSize: 16,
    fontWeight: '600',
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
