import './crypto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { leaveForGoogle } from './google-web';
import type { Cloud, CloudGoal, CloudVersion } from './sync';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** The most goals per request; Supabase returns at most 1000 rows. */
const PAGE = 500;
/** Ids go in the address of the request, which has to stay short. */
const IDS_PER_REQUEST = 50;

/**
 * Where the phone's sign-in ends. iOS hands it back to the app that asked, so
 * this works in Expo Go too, whose own address Supabase refuses on Wi-Fi: it
 * never returns to an IP address.
 */
const PHONE_RETURN = 'juggle://signed-in';

/** Null without a Supabase project: goals then stay on the device. */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        // Syncing tries again by itself, and says so in the meantime.
        db: { retry: false, timeout: 15_000 },
        auth: {
          storage: AsyncStorage,
          storageKey: 'juggle.auth.v1',
          flowType: 'pkce',
          // The website comes back from Google with a code in its address.
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export function supabaseCloud(client: SupabaseClient): Cloud {
  const table = () => client.from('goals');
  return {
    async versions() {
      const all: CloudVersion[] = [];
      for (;;) {
        const { data } = await table()
          .select('id, edited_at, deleted')
          .order('id')
          .range(all.length, all.length + PAGE - 1)
          .throwOnError();
        all.push(...data);
        if (data.length < PAGE) return all;
      }
    },
    async goals(ids) {
      const all: CloudGoal[] = [];
      for (const some of chunks(ids, IDS_PER_REQUEST)) {
        const { data } = await table()
          .select('id, body, edited_at, deleted')
          .in('id', some)
          .throwOnError();
        all.push(...data);
      }
      return all;
    },
    async send(goals) {
      const all: { id: string; edited_at: string }[] = [];
      for (const some of chunks(goals, IDS_PER_REQUEST)) {
        const { data } = await table()
          .upsert(some, { onConflict: 'user_id,id' })
          .select('id, edited_at')
          .throwOnError();
        all.push(...data);
      }
      return all;
    },
  };
}

/**
 * Where AI apps connect to: the website, which passes it on (`vercel.ts`), or
 * the project itself. AI apps name the connection after this address.
 */
const site = process.env.EXPO_PUBLIC_SITE_URL?.replace(/\/$/, '');
export const AI_ADDRESS = url
  ? site
    ? `${site}/mcp`
    : `${url}/functions/v1/mcp`
  : null;

/**
 * With Google's public name for this app, the website asks Google itself.
 * Without it, Supabase asks, and Google shows people the project's address.
 */
const googleClient = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;

/**
 * Opens Google's sign-in. The website leaves for it and comes back, to
 * `returnTo` if given; the phone shows it on top. False when the person
 * closed it.
 */
export async function signInWithGoogle(
  client: SupabaseClient,
  returnTo?: string,
): Promise<boolean> {
  const web = Platform.OS === 'web';
  if (web && googleClient) {
    const next = new URL(returnTo ?? '/', window.location.origin);
    await leaveForGoogle(googleClient, `${next.pathname}${next.search}`);
    return true;
  }
  const redirectTo = web ? (returnTo ?? window.location.origin) : PHONE_RETURN;
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: !web,
      // Lets people with several accounts choose.
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
  if (web) return true;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;
  const answer = new URL(result.url).searchParams;
  const code = answer.get('code');
  if (!code) throw new Error(answer.get('error_description') ?? 'No code');
  const exchanged = await client.auth.exchangeCodeForSession(code);
  if (exchanged.error) throw exchanged.error;
  return true;
}
