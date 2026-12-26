import type { SupabaseClient } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';

import { signInWithGoogle } from '@/sync/supabase';

jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const open = jest.mocked(WebBrowser.openAuthSessionAsync);

function client() {
  const auth = {
    signInWithOAuth: jest.fn(async () => ({
      data: { url: 'https://example.com/authorize' },
      error: null,
    })),
    exchangeCodeForSession: jest.fn(async () => ({ error: null })),
  };
  return { auth, asClient: { auth } as unknown as SupabaseClient };
}

describe('signing in on a phone', () => {
  it('returns to the app, never to an address Supabase refuses', async () => {
    const { auth, asClient } = client();
    // The way Supabase writes it, with a slash and a fragment.
    open.mockResolvedValue({
      type: 'success',
      url: 'juggle://signed-in/?code=abc-123#',
    });
    expect(await signInWithGoogle(asClient)).toBe(true);
    // An IP address, as Expo Go has on Wi-Fi, falls back to the website.
    expect(open).toHaveBeenCalledWith(
      'https://example.com/authorize',
      'juggle://signed-in',
    );
    expect(auth.signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({ redirectTo: 'juggle://signed-in' }),
      }),
    );
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc-123');
  });

  it('is quiet when the person closes it, and passes on a refusal', async () => {
    const { auth, asClient } = client();
    open.mockResolvedValue({
      type: 'cancel',
    } as WebBrowser.WebBrowserAuthSessionResult);
    expect(await signInWithGoogle(asClient)).toBe(false);
    open.mockResolvedValue({
      type: 'success',
      url: 'juggle://signed-in/?error=access_denied&error_description=No#x',
    });
    await expect(signInWithGoogle(asClient)).rejects.toThrow('No');
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });
});
