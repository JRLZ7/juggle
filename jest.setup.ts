import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import { setUpTests } from 'react-native-reanimated';

import 'react-native-gesture-handler/jestSetup';

// Gesture Handler 3.3.0 asks Worklets 0.13.3 for the UI runtime on a deferred
// tick, which throws in Jest because Worklets runs its web fallback there. The
// runtime only matters on a device, so hand back a placeholder in tests.
// TODO: remove once Gesture Handler's jestSetup covers getUIRuntimeHolder.
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
}));

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

setUpTests();

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
