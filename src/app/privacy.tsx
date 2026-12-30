import { router } from 'expo-router';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/goal-menu';
import { useTheme } from '@/theme/tokens';

const QUESTIONS = 'https://github.com/JRLZ7/juggle/issues';

const PARTS: { title: string; text: string }[] = [
  {
    title: 'Without signing in',
    text: 'Your goals stay on your device. Nobody else can see them, and clearing your browser or deleting the app deletes them.',
  },
  {
    title: 'When you sign in',
    text: 'Google tells Juggle your name, email address and profile picture, and nothing else. Juggle never sees your password. Your goals, steps, notes and history are then also saved online with Supabase, the database service Juggle uses, so your devices show the same thing.',
  },
  {
    title: 'Who can see your goals',
    text: 'Other people who use Juggle cannot. The person who runs Juggle could open the database to fix a problem, so do not put passwords or other secrets in your notes.',
  },
  {
    title: 'AI apps',
    text: 'Claude, ChatGPT or another AI app sees your goals only if you connect it, and changes them only if you allow that too. What it reads is then also covered by that company’s own privacy rules. You can disconnect it at any time. Juggle keeps what an AI changed for about 30 days, so you can undo it.',
  },
  {
    title: 'What Juggle does not do',
    text: 'No ads, no tracking, and no selling or sharing of what you write.',
  },
  {
    title: 'Deleting everything',
    text: 'Open Synced at the end of Today and choose "Delete my account and data". Your account and every goal saved online are deleted right away. The goals on that device stay until you delete them there.',
  },
];

/** What Juggle keeps, in plain words. Update it whenever that changes. */
export default function PrivacyScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const text = { color: theme.textSecondary };
  return (
    <ScrollView
      testID="privacy"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 40 },
      ]}
    >
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: theme.textPrimary }]}
      >
        What Juggle keeps about you
      </Text>
      {PARTS.map((part) => (
        <View key={part.title} style={styles.part}>
          <Text
            accessibilityRole="header"
            style={[styles.partTitle, { color: theme.textPrimary }]}
          >
            {part.title}
          </Text>
          <Text style={[styles.text, text]}>{part.text}</Text>
        </View>
      ))}
      <Text style={[styles.text, text]}>
        Questions? Ask on{' '}
        <Text
          accessibilityRole="link"
          onPress={() => Linking.openURL(QUESTIONS)}
          style={[styles.link, { color: theme.textPrimary }]}
        >
          GitHub
        </Text>
        , where all of Juggle’s code is public. Last changed December 30, 2026.
      </Text>
      <ActionButton
        testID="privacy-back"
        label="Back to Juggle"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace('/')
        }
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 24,
    gap: 24,
  },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  part: { gap: 6 },
  partTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  text: { fontSize: 15, lineHeight: 22 },
  link: { fontWeight: '600' },
});
