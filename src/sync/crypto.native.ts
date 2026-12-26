import * as Crypto from 'expo-crypto';

// Supabase signs in with random numbers and SHA-256 from the web's `crypto`,
// and quietly falls back to weaker ones when it is missing.
if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      getRandomValues: Crypto.getRandomValues,
      randomUUID: Crypto.randomUUID,
      subtle: { digest: Crypto.digest },
    },
  });
}
