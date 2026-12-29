import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { ChangeSwitch } from '@/components/ai-apps';
import { ActionButton } from '@/components/goal-menu';
import { GoogleButton } from '@/components/google-button';
import {
  type AiRequest,
  allowRequest,
  readRequest,
  refuseRequest,
} from '@/sync/ai-apps';
import { signInWithGoogle, supabase } from '@/sync/supabase';
import { useTheme } from '@/theme/tokens';

const EXPIRED =
  'This request does not work anymore. Start again from your AI app.';

/** Back to the AI app, which named this address itself. */
function goTo(address: string) {
  if (/^(javascript|data|blob|vbscript):/i.test(address.trim())) {
    throw new Error('Not an address to go to');
  }
  if (Platform.OS === 'web') window.location.assign(address);
  else Linking.openURL(address);
}

/** Where an AI app sends the person to be let in to their goals. */
export default function ConsentScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ authorization_id?: string }>();
  const asked = params.authorization_id;
  // It becomes part of an address, so nothing but an id will do.
  const id = typeof asked === 'string' && /^[\w-]+$/.test(asked) ? asked : '';
  // Undefined until it is known whether someone is signed in.
  const [person, setPerson] = useState<
    { id: string; email: string } | null | undefined
  >();
  const [request, setRequest] = useState<AiRequest | null>(null);
  const [canChange, setCanChange] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const usable = supabase !== null && id !== '';

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      setPerson((now) =>
        user
          ? now?.id === user.id
            ? now
            : { id: user.id, email: user.email ?? '' }
          : null,
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const personId = person?.id;
  useEffect(() => {
    if (!supabase || !id || !personId) return;
    let here = true;
    readRequest(supabase, id)
      .then((found) => {
        if (!here) return;
        if ('goTo' in found) goTo(found.goTo);
        else setRequest(found);
      })
      .catch((error) => {
        console.warn('Could not read the request', error);
        if (here) setProblem(EXPIRED);
      });
    return () => {
      here = false;
    };
  }, [id, personId]);

  const run = async (action: () => Promise<void>, failed: string) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await action();
      // Stays busy: the page is on its way to somewhere else.
    } catch (error) {
      console.warn(failed, error);
      setProblem(failed);
      setBusy(false);
    }
  };
  const signIn = () =>
    run(async () => {
      if (!supabase) return;
      const page = Platform.OS === 'web' ? window.location : null;
      await signInWithGoogle(
        supabase,
        page
          ? `${page.origin}${page.pathname}?authorization_id=${encodeURIComponent(id)}`
          : undefined,
      );
      if (!page) setBusy(false);
    }, 'Could not sign in. Check your connection and try again.');
  const answer = (allowed: boolean) =>
    run(async () => {
      if (!supabase || !request) return;
      goTo(
        allowed
          ? await allowRequest(supabase, id, request, canChange)
          : await refuseRequest(supabase, id),
      );
    }, 'That did not work. Try again, or start again from your AI app.');

  let title = 'Connect an AI app';
  let about: string | null = null;
  if (!usable) about = EXPIRED;
  else if (person === null) about = 'Sign in to Juggle first.';
  else if (request) {
    title = `Connect ${request.name} to Juggle?`;
    about =
      'It can read your goals, steps, notes and history. It cannot delete goals unless you allow that later, in Juggle.';
  } else if (!problem) about = 'One moment...';

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <View
        testID="consent-card"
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
          {about ? (
            <Text style={[styles.about, { color: theme.textSecondary }]}>
              {about}
            </Text>
          ) : null}
          {problem ? (
            <Text
              testID="consent-problem"
              accessibilityRole="alert"
              style={[styles.about, { color: theme.danger }]}
            >
              {problem}
            </Text>
          ) : null}
        </View>

        {usable && person === null ? (
          <GoogleButton testID="consent-google" onPress={signIn} />
        ) : null}

        {person && request ? (
          <>
            <ChangeSwitch
              testID="consent-change"
              value={canChange}
              onChange={setCanChange}
            />
            <View style={[styles.actions, busy && styles.busy]}>
              <ActionButton
                testID="consent-allow"
                label="Connect"
                filled
                onPress={() => answer(true)}
              />
              <ActionButton
                testID="consent-refuse"
                label="Cancel"
                onPress={() => answer(false)}
              />
            </View>
            {/* Apps choose their own name, so this is how to tell a fake. */}
            <Text style={[styles.hint, { color: theme.textSecondary }]}>
              {`${
                request.site
                  ? `You go back to ${request.site}.`
                  : 'You go back to an app on this device.'
              } Only connect if you just started this yourself.\nSigned in as ${person.email}`}
            </Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 18,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.08)',
  },
  words: { gap: 6 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  about: { fontSize: 15, lineHeight: 21 },
  actions: { gap: 8 },
  busy: { opacity: 0.5 },
  hint: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
