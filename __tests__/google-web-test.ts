import type { SupabaseClient } from '@supabase/supabase-js';

import { leaveForGoogle, returnFromGoogle } from '@/sync/google-web';

const kept = new Map<string, string>();
const assign = jest.fn();
const signInWithIdToken = jest.fn(async (_credentials: { nonce: string }) => ({
  error: null as Error | null,
}));
const client = { auth: { signInWithIdToken } } as unknown as SupabaseClient;

beforeEach(() => {
  kept.clear();
  assign.mockClear();
  signInWithIdToken.mockClear();
  signInWithIdToken.mockImplementation(async () => ({ error: null }));
  Object.assign(window, {
    location: { origin: 'https://juggle.example', assign },
    sessionStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
      removeItem: (key: string) => kept.delete(key),
    },
  });
});

async function leave() {
  await leaveForGoogle('client-1', '/oauth/consent?authorization_id=ask1');
  return (assign.mock.calls[0][0] as URL).searchParams;
}

describe('signing in with Google on the website', () => {
  it('comes back to the website, where the person was', async () => {
    const asked = await leave();
    expect(asked.get('redirect_uri')).toBe(
      'https://juggle.example/oauth/google',
    );
    expect(asked.get('client_id')).toBe('client-1');

    expect(
      await returnFromGoogle(client, `#state=${asked.get('state')}&id_token=t`),
    ).toBe('/oauth/consent?authorization_id=ask1');
    const { nonce } = signInWithIdToken.mock.calls[0]?.[0] ?? { nonce: '' };
    const hash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(nonce),
    );
    // Google only ever sees the hash.
    expect(asked.get('nonce')).toBe(Buffer.from(hash).toString('hex'));
  });

  it('takes an answer once, and only one it asked for', async () => {
    const asked = await leave();
    const answer = `#state=${asked.get('state')}&id_token=t`;
    await returnFromGoogle(client, answer);
    await expect(returnFromGoogle(client, answer)).rejects.toThrow('here');
    await leave();
    await expect(
      returnFromGoogle(client, '#state=other&id_token=t'),
    ).rejects.toThrow('here');
    expect(signInWithIdToken).toHaveBeenCalledTimes(1);
  });

  it('goes back when the person changes their mind', async () => {
    const asked = await leave();
    expect(
      await returnFromGoogle(
        client,
        `#state=${asked.get('state')}&error=access_denied`,
      ),
    ).toBe('/oauth/consent?authorization_id=ask1');
    expect(signInWithIdToken).not.toHaveBeenCalled();
  });

  it('passes on what went wrong', async () => {
    const asked = await leave();
    signInWithIdToken.mockResolvedValue({ error: new Error('Bad token') });
    await expect(
      returnFromGoogle(client, `#state=${asked.get('state')}&id_token=t`),
    ).rejects.toThrow('Bad token');
  });
});
