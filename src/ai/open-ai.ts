import { Linking, Platform } from 'react-native';

import { type AiPlace, addressFor } from './ask';

/** Opens the person's AI app with a message ready. They send it themselves. */
export function openAi(place: AiPlace, message: string): void {
  const address = addressFor(place, message);
  // An app opens over the page, which a new tab would only leave empty.
  if (Platform.OS === 'web' && !address.startsWith('https:')) {
    window.location.assign(address);
  } else {
    Linking.openURL(address).catch(() => {});
  }
}
