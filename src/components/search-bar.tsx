import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '@/theme/tokens';

export function SearchBar({
  value,
  onChange,
  onFocusChange,
}: {
  value: string;
  onChange(v: string): void;
  onFocusChange?(focused: boolean): void;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const focus = (next: boolean) => {
    setFocused(next);
    onFocusChange?.(next);
  };

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: theme.surface,
          borderColor: focused ? theme.textMuted : theme.border,
        },
      ]}
    >
      <Feather name="search" size={18} color={theme.textMuted} />
      <TextInput
        testID="search-input"
        value={value}
        onChangeText={onChange}
        onFocus={() => focus(true)}
        onBlur={() => focus(false)}
        placeholder="Search your goals"
        placeholderTextColor={theme.textMuted}
        accessibilityLabel="Search your goals"
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={[styles.input, { color: theme.textPrimary }]}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChange('')}
          hitSlop={8}
          style={({ pressed }) => [
            styles.clear,
            { backgroundColor: theme.surfaceMuted, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Feather name="x" size={14} color={theme.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 52,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 18,
    paddingRight: 12,
    gap: 10,
  },
  input: {
    flex: 1,
    alignSelf: 'stretch',
    fontSize: 16,
    ...Platform.select({ web: { outlineStyle: 'none' } as object }),
  },
  clear: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
