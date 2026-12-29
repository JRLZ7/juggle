import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { type AiPlace, isAiPlace } from './ask';

const PLACE_KEY = 'juggle.aiPlace.v1';

/** The AI app the person chose on this device, or null before they did. */
export function useAiPlace(): [AiPlace | null, (place: AiPlace) => void] {
  const [place, setPlace] = useState<AiPlace | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(PLACE_KEY)
      .then((saved) => {
        if (isAiPlace(saved)) setPlace((now) => now ?? saved);
      })
      .catch(() => {});
  }, []);
  const choose = useCallback((next: AiPlace) => {
    setPlace(next);
    AsyncStorage.setItem(PLACE_KEY, next).catch(() => {});
  }, []);
  return [place, choose];
}
