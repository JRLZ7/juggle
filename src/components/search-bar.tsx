import Feather from '@expo/vector-icons/Feather';
import { type RefObject, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';

import { useTheme } from '@/theme/tokens';

/** A key press; only the web says which modifier keys were down. */
interface WebKey {
  key: string;
  shiftKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
}

export function SearchBar({
  inputRef,
  value,
  onChange,
  onFocusChange,
  onStep,
  onOpen,
}: {
  inputRef?: RefObject<TextInputInstance | null>;
  value: string;
  onChange(v: string): void;
  onFocusChange?(focused: boolean): void;
  /** Goes to the next or previous match. Missing when there is no other. */
  onStep?(by: 1 | -1): void;
  /** Opens the match in the middle. Missing when nothing matches. */
  onOpen?(): void;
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
        ref={inputRef}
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
        returnKeyType={onStep ? 'next' : 'search'}
        // On a phone, Return goes through the matches while there are more. On
        // web the arrows do, and Enter opens the one in the middle; without a
        // match it stays, to fix the words. The web reads only blurOnSubmit.
        submitBehavior={onStep ? 'submit' : 'blurAndSubmit'}
        blurOnSubmit={Platform.OS !== 'web' && !onStep}
        onSubmitEditing={() =>
          Platform.OS === 'web' ? onOpen?.() : onStep?.(1)
        }
        onKeyPress={(event) => {
          const { key, shiftKey, metaKey, ctrlKey } =
            event.nativeEvent as WebKey;
          let action: (() => void) | undefined;
          if (key === 'Enter' && (metaKey || ctrlKey)) action = onOpen;
          else if (key === 'ArrowDown') action = onStep && (() => onStep(1));
          else if (key === 'ArrowUp' || (key === 'Enter' && shiftKey)) {
            action = onStep && (() => onStep(-1));
          }
          if (!action) return;
          // Keeps the cursor in place, and Enter from also being a plain one.
          event.preventDefault();
          action();
        }}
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
    // A web text box refuses to get narrow without this.
    minWidth: 0,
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
