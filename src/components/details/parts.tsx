import Feather from '@expo/vector-icons/Feather';
import { useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
} from 'react-native';

import {
  describeDeadline,
  type ParsedDeadline,
  parseDeadline,
} from '@/goals/deadline-parse';
import {
  type DeadlinePreset,
  deadlineFromPreset,
  type GoalDetails,
} from '@/goals/goals';
import type { ChipKind, PlanChip } from '@/goals/plan-chips';
import type { Theme } from '@/theme/tokens';

const webInput = Platform.select({
  web: { outlineStyle: 'none' } as object,
});

export function DetailInput({
  ref,
  ...props
}: TextInputProps & { ref?: React.Ref<TextInputInstance> }) {
  const own = useRef<TextInputInstance | null>(null);
  // autoFocus alone can miss on iOS when the field mounts mid-animation, so
  // focus once more after it has settled.
  const autoFocus = props.autoFocus;
  useEffect(() => {
    if (!autoFocus) return;
    const timer = setTimeout(() => {
      if (!own.current?.isFocused()) own.current?.focus();
    }, 120);
    return () => clearTimeout(timer);
  }, [autoFocus]);
  return (
    <TextInput
      ref={(node) => {
        own.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      returnKeyType="done"
      submitBehavior="blurAndSubmit"
      {...props}
      style={[props.style, webInput]}
    />
  );
}

/** "Steps" with a See all button on the right. */
export function SectionHeader({
  title,
  theme,
  testID,
  actionLabel = 'See all',
  icon = 'edit-3',
  onAction,
}: {
  title: string;
  theme: Theme;
  testID?: string;
  actionLabel?: string;
  icon?: keyof typeof Feather.glyphMap | null;
  onAction?(): void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
        {title}
      </Text>
      {onAction ? (
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}, ${title.toLowerCase()}`}
          onPress={onAction}
          hitSlop={8}
          style={({ pressed, hovered }) => [
            styles.seeAll,
            (pressed || hovered) && { backgroundColor: theme.surfaceMuted },
          ]}
        >
          <Text style={[styles.seeAllText, { color: theme.textSecondary }]}>
            {actionLabel}
          </Text>
          {icon ? (
            <Feather name={icon} size={13} color={theme.textSecondary} />
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

/** Back button and a title for a See all page. */
export function PageHeader({
  title,
  theme,
  right,
  onBack,
}: {
  title: string;
  theme: Theme;
  right?: React.ReactNode;
  onBack(): void;
}) {
  return (
    <View style={styles.pageHeader}>
      <Pressable
        testID="details-back"
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack}
        hitSlop={8}
        style={({ pressed, hovered }) => [
          styles.back,
          (pressed || hovered) && { backgroundColor: theme.surfaceMuted },
        ]}
      >
        <Feather name="chevron-left" size={20} color={theme.textSecondary} />
        <Text style={[styles.backText, { color: theme.textSecondary }]}>
          Back
        </Text>
      </Pressable>
      <Text
        accessibilityRole="header"
        pointerEvents="none"
        style={[styles.pageTitle, { color: theme.textPrimary }]}
      >
        {title}
      </Text>
      <View style={styles.pageRight}>{right}</View>
    </View>
  );
}

const CHIP_ICONS: Record<ChipKind, keyof typeof Feather.glyphMap> = {
  day: 'calendar',
  time: 'clock',
  place: 'map-pin',
  obstacle: 'alert-circle',
};

export function PlanChips({
  chips,
  theme,
  tintText,
  tintFill,
  onHide,
}: {
  chips: PlanChip[];
  theme: Theme;
  tintText: string;
  tintFill: string;
  onHide(key: string): void;
}) {
  if (chips.length === 0) return null;
  return (
    <View style={styles.chips}>
      {chips.map((chip) => (
        <Pressable
          key={chip.key}
          testID={`plan-chip-${chip.kind}`}
          accessibilityRole="button"
          accessibilityLabel={`${chip.label}, hide`}
          onPress={() => onHide(chip.key)}
          style={({ pressed, hovered }) => [
            styles.chip,
            {
              backgroundColor:
                chip.kind === 'obstacle' ? theme.surfaceMuted : tintFill,
              opacity: pressed ? 0.6 : 1,
            },
            hovered && styles.chipHover,
          ]}
        >
          <Feather
            name={CHIP_ICONS[chip.kind]}
            size={12}
            color={chip.kind === 'obstacle' ? theme.textSecondary : tintText}
          />
          <Text
            numberOfLines={1}
            style={[
              styles.chipText,
              {
                color:
                  chip.kind === 'obstacle' ? theme.textSecondary : tintText,
              },
            ]}
          >
            {chip.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const PRESETS: { preset: DeadlinePreset; label: string }[] = [
  { preset: '1w', label: '1 week' },
  { preset: '1m', label: '1 month' },
  { preset: '3m', label: '3 months' },
  { preset: 'none', label: 'No deadline' },
];

/** Type a deadline; the best guess shows as a pill to accept. */
export function DeadlineEditor({
  theme,
  tintText,
  tintFill,
  now,
  onFocus,
  onSave,
}: {
  theme: Theme;
  tintText: string;
  tintFill: string;
  now: Date;
  onFocus?(): void;
  onSave(patch: GoalDetails): void;
}) {
  const [draft, setDraft] = useState('');
  const parsed = parseDeadline(draft, now);
  const accept = (result: ParsedDeadline | null) => {
    if (!result) return;
    onSave({
      deadline: result.latest.toISOString(),
      deadlineEarliest: result.earliest?.toISOString(),
    });
  };
  const preset = (choice: DeadlinePreset) => {
    const date = deadlineFromPreset(choice, new Date());
    onSave({
      deadline: date ? date.toISOString() : null,
      deadlineEarliest: undefined,
    });
  };

  return (
    <View
      testID="deadline-editor"
      style={[styles.deadlineBox, { backgroundColor: theme.surfaceMuted }]}
    >
      <DetailInput
        testID="deadline-input"
        value={draft}
        onChangeText={setDraft}
        autoFocus
        onFocus={onFocus}
        placeholder="next Friday, Mar 3, or 2-3 weeks"
        placeholderTextColor={theme.textMuted}
        accessibilityLabel="Deadline"
        submitBehavior="submit"
        onSubmitEditing={(event) =>
          accept(parseDeadline(event.nativeEvent.text ?? draft, now))
        }
        style={[styles.deadlineInput, { color: theme.textPrimary }]}
      />
      {parsed ? (
        <Pressable
          testID="deadline-suggestion"
          accessibilityRole="button"
          accessibilityLabel={`Set deadline: ${describeDeadline(parsed, now)}`}
          onPress={() => accept(parsed)}
          style={({ pressed }) => [
            styles.suggestion,
            { backgroundColor: tintFill, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Feather name="corner-down-left" size={13} color={tintText} />
          <Text style={[styles.suggestionText, { color: tintText }]}>
            {describeDeadline(parsed, now)}
          </Text>
        </Pressable>
      ) : draft.trim() ? (
        <Text style={[styles.hint, { color: theme.textMuted }]}>
          Try a date like Mar 3, or 2 weeks
        </Text>
      ) : null}
      <View style={styles.presets}>
        {PRESETS.map(({ preset: choice, label }) => (
          <Pressable
            key={choice}
            accessibilityRole="button"
            onPress={() => preset(choice)}
            style={({ pressed, hovered }) => [
              styles.preset,
              { borderColor: theme.border, backgroundColor: theme.surface },
              (pressed || hovered) && { opacity: 0.7 },
            ]}
          >
            <Text style={[styles.presetText, { color: theme.textSecondary }]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export interface MenuAction {
  label: string;
  danger?: boolean;
  onPress(): void;
}

/** A small action sheet inside the card, for one step or entry. */
export function ItemMenu({
  title,
  actions,
  theme,
  onClose,
}: {
  title: string;
  actions: MenuAction[];
  theme: Theme;
  onClose(): void;
}) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable
        testID="item-menu-backdrop"
        accessibilityLabel="Close menu"
        onPress={onClose}
        style={[
          StyleSheet.absoluteFill,
          styles.menuDim,
          {
            backgroundColor: theme.dark
              ? 'rgba(0,0,0,0.45)'
              : 'rgba(20,20,24,0.12)',
          },
        ]}
      />
      <View
        testID="item-menu"
        style={[
          styles.menu,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text
          numberOfLines={2}
          style={[styles.menuTitle, { color: theme.textSecondary }]}
        >
          {title}
        </Text>
        {actions.map((action) => (
          <Pressable
            key={action.label}
            accessibilityRole="button"
            onPress={action.onPress}
            style={({ pressed, hovered }) => [
              styles.menuButton,
              { backgroundColor: theme.surfaceMuted },
              (pressed || hovered) && { opacity: 0.75 },
            ]}
          >
            <Text
              style={[
                styles.menuButtonText,
                { color: action.danger ? theme.danger : theme.textPrimary },
              ]}
            >
              {action.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const TOAST_MS = 4000;

export interface ToastState {
  id: number;
  text: string;
  undo(): void;
}

export function Toast({
  toast,
  theme,
  onDone,
}: {
  toast: ToastState | null;
  theme: Theme;
  onDone(): void;
}) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => doneRef.current(), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={styles.toastWrap}>
      <View
        testID="details-toast"
        style={[styles.toast, { backgroundColor: theme.primaryFill }]}
      >
        <Text style={[styles.toastText, { color: theme.onPrimary }]}>
          {toast.text}
        </Text>
        <Pressable
          testID="details-undo"
          accessibilityRole="button"
          onPress={() => {
            toast.undo();
            onDone();
          }}
          hitSlop={10}
        >
          <Text style={[styles.toastUndo, { color: theme.onPrimary }]}>
            Undo
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 28,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginRight: -8,
    borderRadius: 12,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '500',
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingLeft: 4,
    paddingRight: 10,
    marginLeft: -8,
    borderRadius: 16,
    zIndex: 1,
  },
  backText: {
    fontSize: 15,
    fontWeight: '500',
  },
  pageTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '600',
  },
  pageRight: {
    marginLeft: 'auto',
    zIndex: 1,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    maxWidth: '100%',
  },
  chipHover: {
    opacity: 0.8,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  deadlineBox: {
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  deadlineInput: {
    fontSize: 15,
    minHeight: 24,
    paddingVertical: 2,
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
  },
  suggestionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  hint: {
    fontSize: 13,
  },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  preset: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '500',
  },
  menuDim: {
    cursor: 'auto',
  },
  menu: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 8,
    boxShadow: '0 8px 28px rgba(0, 0, 0, 0.16)',
  },
  menuTitle: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 2,
  },
  menuButton: {
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  toastWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 16,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)',
  },
  toastText: {
    fontSize: 14,
  },
  toastUndo: {
    fontSize: 14,
    fontWeight: '700',
  },
});
