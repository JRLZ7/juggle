import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** Top edge of the on-screen keyboard (window y), or null while hidden. */
export function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(
      ios ? 'keyboardWillShow' : 'keyboardDidShow',
      (event) => setTop(event.endCoordinates.screenY),
    );
    const hidden = Keyboard.addListener(
      ios ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setTop(null),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return top;
}
