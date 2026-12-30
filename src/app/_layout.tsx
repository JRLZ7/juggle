import { Stack } from 'expo-router';
import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Confetti } from '@/components/confetti';
import { useTheme } from '@/theme/tokens';

export default function RootLayout() {
  const theme = useTheme();
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        {/* The clock and battery, readable on the theme's background. */}
        <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
        <Stack screenOptions={{ headerShown: false }} />
        <Confetti />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
