import { type Href, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { CardPage } from '@/components/card-page';
import { ActionButton } from '@/components/goal-menu';
import { returnFromGoogle } from '@/sync/google-web';
import { supabase } from '@/sync/supabase';

/** Where Google sends people back to on the website, for a moment. */
export default function GoogleScreen() {
  const [failed, setFailed] = useState(false);
  // An answer works once.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const finish = async () => {
      if (!supabase || Platform.OS !== 'web') throw new Error('Not for here');
      const next = await returnFromGoogle(supabase, window.location.hash);
      router.replace(next as Href);
    };
    finish().catch((error) => {
      console.warn('Could not sign in', error);
      setFailed(true);
    });
  }, []);

  return (
    <CardPage
      testID="google-card"
      title={failed ? 'Sign-in did not work' : 'Signing you in'}
      about={
        failed
          ? 'Your goals are safe. Open Juggle and try again.'
          : 'One moment...'
      }
    >
      {failed ? (
        <ActionButton
          testID="google-home"
          label="Open Juggle"
          filled
          onPress={() => router.replace('/')}
        />
      ) : null}
    </CardPage>
  );
}
