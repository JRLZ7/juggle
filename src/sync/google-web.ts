import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Google's sign-in for the website. Google shows people the address it sends
 * them back to, so that is the website's own page, not the database's address.
 */
export const GOOGLE_RETURN = '/oauth/google';

/** Kept in this tab while the person is at Google. */
const LEFT_KEY = 'juggle.google.v1';

interface Left {
  state: string;
  nonce: string;
  returnTo: string;
}

function random(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

/** Leaves for Google. The person comes back to `GOOGLE_RETURN`. */
export async function leaveForGoogle(
  clientId: string,
  returnTo: string,
): Promise<void> {
  const left: Left = { state: random(), nonce: random(), returnTo };
  const address = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  address.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${window.location.origin}${GOOGLE_RETURN}`,
    response_type: 'id_token',
    scope: 'openid email profile',
    state: left.state,
    // Google signs this into its answer. Only this tab knows what it is a
    // hash of, so nobody else can use the answer.
    nonce: await sha256(left.nonce),
    // Lets people with several accounts choose.
    prompt: 'select_account',
  }).toString();
  window.sessionStorage.setItem(LEFT_KEY, JSON.stringify(left));
  window.location.assign(address);
}

/**
 * Signs in with what Google wrote after the `#`, and says which page to go on
 * to. Closing Google's page is not a problem: the person just goes back.
 */
export async function returnFromGoogle(
  client: SupabaseClient,
  hash: string,
): Promise<string> {
  const kept = window.sessionStorage.getItem(LEFT_KEY);
  window.sessionStorage.removeItem(LEFT_KEY);
  const answer = new URLSearchParams(hash.replace(/^#/, ''));
  const left: Left | null = kept ? JSON.parse(kept) : null;
  // Otherwise a link could sign someone in to an account that is not theirs.
  if (!left || answer.get('state') !== left.state) {
    throw new Error('This sign-in did not start here');
  }
  const refused = answer.get('error');
  if (refused === 'access_denied') return left.returnTo;
  const token = answer.get('id_token');
  if (!token) throw new Error(refused ?? 'No answer from Google');
  const { error } = await client.auth.signInWithIdToken({
    provider: 'google',
    token,
    nonce: left.nonce,
  });
  if (error) throw error;
  return left.returnTo;
}
