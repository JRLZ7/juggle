import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { type Goal, type GoalDetails, isOverdue } from '@/goals/goals';
import { useKeyboardTop } from '@/hooks/use-keyboard-top';
import { type Theme, useTheme } from '@/theme/tokens';

/** Where the card grows from: the bubble's center and size on screen. */
export interface BubbleOrigin {
  x: number;
  y: number;
  diameter: number;
  /** The bubble's label size, so the label fades out from where it was. */
  fontSize: number;
}

const MORPH_MS = 420;
const CLOSE_MS = 360;
const CONTENT_DELAY_MS = 200;
const CONTENT_FADE_MS = 220;
const CONTENT_OUT_MS = 120;
const FADE_MS = 200;
const KEYBOARD_MS = 250;
/** Close to iOS sheet motion: quick start, long soft landing. */
const EASE = Easing.bezier(0.32, 0.72, 0, 1);
const SPRING = { damping: 26, stiffness: 260, mass: 1 } as const;

const CARD_RADIUS = 28;
const CARD_PADDING = 20;
const PHONE_WIDTH_SHARE = 0.92;
const MAX_CARD_WIDTH = 560;
const PHONE_CARD_HEIGHT = 540;
const WEB_CARD_HEIGHT = 600;
const CARD_GAP = 8;
const STEP_DONE_MS = 700;
const PROGRESS_STEP = 0.1;
const SWIPE_DISTANCE = 120;
const SWIPE_VELOCITY = 800;

function deadlineWords(goal: Goal, now: Date): string {
  if (goal.deadline === null) return 'No deadline';
  const date = new Date(goal.deadline);
  if (Number.isNaN(date.getTime())) return 'No deadline';
  const day = date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  return isOverdue(goal, now) ? `Was due ${day}` : `Due ${day}`;
}

function relativeTime(at: string, now: Date): string {
  const time = new Date(at).getTime();
  if (Number.isNaN(time)) return '';
  const minutes = Math.floor((now.getTime() - time) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(time).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

const webInput = Platform.select({
  web: { outlineStyle: 'none' } as object,
});

/**
 * A goal's details: the tapped bubble grows in place into a card, and
 * shrinks back into it on close. `focus` runs 0 (bubble) to 1 (card); the
 * field reads it too, so other bubbles step back while the card is open.
 */
export function GoalDetailsCard({
  goal,
  origin,
  focus,
  now,
  onUpdate,
  onClosed,
}: {
  goal: Goal;
  origin: BubbleOrigin;
  focus: SharedValue<number>;
  now: Date;
  onUpdate(id: string, patch: GoalDetails): void;
  onClosed(): void;
}) {
  const theme = useTheme();
  const tint = theme.tints[goal.tint];
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const keyboardTop = useKeyboardTop();
  const web = Platform.OS === 'web';

  // Target card rect, in window coordinates.
  const width = Math.min(window.width * PHONE_WIDTH_SHARE, MAX_CARD_WIDTH);
  const left = (window.width - width) / 2;
  const available = window.height - insets.top - insets.bottom - CARD_GAP * 4;
  // The card hugs its content, up to a phone or web cap.
  const [natural, setNatural] = useState<number | null>(null);
  const restHeight = Math.min(
    natural ?? Number.POSITIVE_INFINITY,
    web ? WEB_CARD_HEIGHT : PHONE_CARD_HEIGHT,
    available,
  );
  const restTop =
    insets.top + (window.height - insets.top - insets.bottom - restHeight) / 2;
  const keyboardUp = keyboardTop !== null && keyboardTop < window.height;
  const top = keyboardUp ? Math.min(restTop, insets.top + CARD_GAP) : restTop;
  const height = keyboardUp
    ? Math.min(restHeight, keyboardTop - CARD_GAP - top)
    : restHeight;

  const toTop = useSharedValue(top);
  const toHeight = useSharedValue(height);
  const content = useSharedValue(reducedMotion ? 1 : 0);
  const fade = useSharedValue(reducedMotion ? 0 : 1);
  const dragY = useSharedValue(0);
  const closing = useRef(false);
  const measured = useRef(false);

  useEffect(() => {
    // The first measurement lands mid-morph, so it takes effect at once.
    if (!measured.current && natural !== null) {
      measured.current = true;
      toTop.value = top;
      toHeight.value = height;
      return;
    }
    const timing = { duration: KEYBOARD_MS, easing: Easing.out(Easing.cubic) };
    toTop.value = withTiming(top, timing);
    toHeight.value = withTiming(height, timing);
  }, [top, height, toTop, toHeight, natural]);

  // Open: grow from the bubble, then bring the content in.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once on open
  useEffect(() => {
    if (reducedMotion) {
      focus.value = 1;
      fade.value = withTiming(1, { duration: FADE_MS });
      return;
    }
    focus.value = 0;
    focus.value = withTiming(1, { duration: MORPH_MS, easing: EASE });
    content.value = withDelay(
      CONTENT_DELAY_MS,
      withTiming(1, { duration: CONTENT_FADE_MS }),
    );
  }, []);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(onClosed);
    };
    if (reducedMotion) {
      fade.value = withTiming(0, { duration: FADE_MS }, (finished) => {
        'worklet';
        if (finished) focus.value = 0;
        done(finished);
      });
      return;
    }
    content.value = withTiming(0, { duration: CONTENT_OUT_MS });
    dragY.value = withTiming(0, { duration: CLOSE_MS, easing: EASE });
    focus.value = withDelay(
      CONTENT_OUT_MS / 2,
      withTiming(0, { duration: CLOSE_MS, easing: EASE }, done),
    );
  };

  // Escape closes on web.
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!web || typeof document === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [web]);

  const closeFromGesture = () => closeRef.current();
  const pan = usePanGesture({
    testID: 'details-pan',
    enabled: !web && !keyboardUp,
    activeOffsetY: 12,
    failOffsetX: [-20, 20],
    onUpdate: (event) => {
      'worklet';
      dragY.value = Math.max(0, event.translationY);
    },
    onDeactivate: (event) => {
      'worklet';
      if (
        event.translationY > SWIPE_DISTANCE ||
        event.velocityY > SWIPE_VELOCITY
      ) {
        scheduleOnRN(closeFromGesture);
      } else {
        dragY.value = withSpring(0, SPRING);
      }
    },
  });

  const from = {
    left: origin.x - origin.diameter / 2,
    top: origin.y - origin.diameter / 2,
    size: origin.diameter,
  };
  const fill = tint.fill;
  const surface = theme.surface;

  const dimStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, focus.value) * fade.value,
  }));
  const cardStyle = useAnimatedStyle(() => {
    const p = focus.value;
    return {
      left: interpolate(p, [0, 1], [from.left, left]),
      top: interpolate(p, [0, 1], [from.top, toTop.value]),
      width: interpolate(p, [0, 1], [from.size, width]),
      height: interpolate(p, [0, 1], [from.size, toHeight.value]),
      borderRadius: interpolate(p, [0, 1], [from.size / 2, CARD_RADIUS]),
      backgroundColor: interpolateColor(p, [0, 0.7], [fill, surface]),
      opacity: fade.value,
      transform: [{ translateY: dragY.value }],
    };
  }, [from.left, from.top, from.size, left, width, fill, surface]);
  // The bubble's progress level fades as the bubble becomes the card.
  const progress = Math.min(1, Math.max(0, goal.progress ?? 0));
  const fillStyle = useAnimatedStyle(() => ({
    opacity: interpolate(focus.value, [0, 0.4], [0.22, 0], 'clamp'),
  }));
  const labelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(focus.value, [0, 0.3], [1, 0], 'clamp'),
  }));
  const contentStyle = useAnimatedStyle(() => ({
    opacity: content.value,
    height: toHeight.value,
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: theme.dark
              ? 'rgba(0,0,0,0.5)'
              : 'rgba(20,20,24,0.22)',
          },
          dimStyle,
        ]}
      >
        <Pressable
          testID="details-dim"
          accessibilityRole="button"
          accessibilityLabel="Close details"
          onPress={close}
          style={[StyleSheet.absoluteFill, styles.dim]}
        />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          testID="details-card"
          style={[styles.card, { borderColor: theme.border }, cardStyle]}
        >
          {progress > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.ghostFill,
                { height: `${progress * 100}%`, backgroundColor: tint.text },
                fillStyle,
              ]}
            />
          ) : null}
          <Animated.View
            pointerEvents="none"
            style={[styles.ghostLabel, labelStyle]}
          >
            <Text
              numberOfLines={3}
              style={[
                styles.ghostText,
                {
                  color: tint.text,
                  maxWidth: origin.diameter * 0.84,
                  fontSize: origin.fontSize,
                  lineHeight: Math.round(origin.fontSize * 1.3),
                },
              ]}
            >
              {goal.text}
            </Text>
          </Animated.View>
          <Animated.View style={[{ width }, contentStyle]}>
            <DetailsContent
              goal={goal}
              theme={theme}
              now={now}
              keyboardTop={keyboardUp ? keyboardTop : null}
              onNaturalHeight={setNatural}
              onUpdate={(patch) => onUpdate(goal.id, patch)}
              onClose={close}
            />
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function DetailsContent({
  goal,
  theme,
  now,
  keyboardTop,
  onNaturalHeight,
  onUpdate,
  onClose,
}: {
  goal: Goal;
  theme: Theme;
  now: Date;
  keyboardTop: number | null;
  onNaturalHeight(height: number): void;
  onUpdate(patch: GoalDetails): void;
  onClose(): void;
}) {
  const tint = theme.tints[goal.tint];
  const progress = Math.min(1, Math.max(0, goal.progress ?? 0));
  const scroll = useRef<ScrollViewInstance>(null);
  // Where each section sits in the content, so the one being edited can be
  // scrolled just above the keyboard (and no further).
  const editing = useRef<string | null>(null);
  const sections = useRef<Record<string, { y: number; height: number }>>({});
  const viewportRef = useRef(0);
  const [viewport, setViewport] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);

  const reveal = () => {
    const section = editing.current && sections.current[editing.current];
    if (!section) return;
    const y = section.y + section.height + 12 - viewportRef.current;
    if (y > 0) scroll.current?.scrollTo({ y, animated: true });
  };
  const revealRef = useRef(reveal);
  revealRef.current = reveal;

  useEffect(() => {
    if (keyboardTop === null) return;
    // After the card has shrunk to fit above the keyboard.
    const timer = setTimeout(() => revealRef.current(), KEYBOARD_MS + 40);
    return () => clearTimeout(timer);
  }, [keyboardTop]);

  const onEditStart = (section: string) => {
    editing.current = section;
    if (keyboardTop !== null) reveal();
  };
  const track =
    (section: string) =>
    (event: { nativeEvent: { layout: { y: number; height: number } } }) => {
      const { y, height } = event.nativeEvent.layout;
      sections.current[section] = { y, height };
    };

  const muted = { color: theme.textMuted };
  const label = [styles.sectionLabel, { color: theme.textSecondary }];

  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={contentHeight > viewport + 1}
      onLayout={(event) => {
        viewportRef.current = event.nativeEvent.layout.height;
        setViewport(event.nativeEvent.layout.height);
      }}
      onContentSizeChange={(_, h) => {
        setContentHeight(h);
        onNaturalHeight(Math.ceil(h));
      }}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[styles.title, { color: theme.textPrimary }]}
        >
          {goal.text}
        </Text>
        <Pressable
          testID="details-close"
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          hitSlop={8}
          style={({ pressed, hovered }) => [
            styles.closeButton,
            (pressed || hovered) && { backgroundColor: theme.surfaceMuted },
          ]}
        >
          <Feather name="chevron-down" size={22} color={theme.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.progressRow}>
        <View style={[styles.track, { backgroundColor: tint.fill }]}>
          <View
            style={[
              styles.bar,
              { width: `${progress * 100}%`, backgroundColor: tint.text },
            ]}
          />
        </View>
        <Text style={[styles.meta, muted]}>{deadlineWords(goal, now)}</Text>
      </View>

      <View style={styles.section} onLayout={track('step')}>
        <Text style={label}>Next step</Text>
        <NextStep
          goal={goal}
          theme={theme}
          onFocus={() => onEditStart('step')}
          onUpdate={onUpdate}
        />
      </View>

      <View
        style={[styles.rows, { borderColor: theme.border }]}
        onLayout={track('rows')}
      >
        <EditableRow
          label="When"
          value={goal.when}
          placeholder="Pick a time and place"
          theme={theme}
          onFocus={() => onEditStart('rows')}
          onSave={(when) => onUpdate({ when })}
        />
        <View style={[styles.rule, { backgroundColor: theme.border }]} />
        <EditableRow
          label="Might get in the way"
          value={goal.obstacle}
          placeholder="Name one obstacle"
          theme={theme}
          onFocus={() => onEditStart('rows')}
          onSave={(obstacle) => onUpdate({ obstacle })}
        />
      </View>

      <View style={styles.section} onLayout={track('update')}>
        <View style={styles.labelRow}>
          <Text style={label}>Pick up here</Text>
          {goal.lastUpdate ? (
            <Text style={[styles.meta, muted]}>
              {relativeTime(goal.lastUpdate.at, now)}
            </Text>
          ) : null}
        </View>
        <Text
          style={[
            styles.update,
            { color: goal.lastUpdate ? theme.textPrimary : theme.textMuted },
          ]}
        >
          {goal.lastUpdate?.text ?? 'Your latest update will show here'}
        </Text>
        <UpdateInput
          theme={theme}
          onFocus={() => onEditStart('update')}
          onSave={(text) =>
            onUpdate({ lastUpdate: { text, at: new Date().toISOString() } })
          }
        />
      </View>

      <View style={styles.refine}>
        <Ionicons name="sparkles-outline" size={15} color={theme.textMuted} />
        <Text style={[styles.refineText, muted]}>Refine with AI</Text>
      </View>
    </ScrollView>
  );
}

function NextStep({
  goal,
  theme,
  onFocus,
  onUpdate,
}: {
  goal: Goal;
  theme: Theme;
  onFocus(): void;
  onUpdate(patch: GoalDetails): void;
}) {
  const tint = theme.tints[goal.tint];
  const [checked, setChecked] = useState(false);
  const [editing, setEditing] = useState(false);
  const [justDone, setJustDone] = useState(false);
  const [draft, setDraft] = useState('');
  const step = goal.nextStep?.trim() ?? '';
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const check = () => {
    if (checked) return;
    setChecked(true);
    onUpdate({ progress: Math.min(1, (goal.progress ?? 0) + PROGRESS_STEP) });
    timer.current = setTimeout(() => {
      onUpdate({ nextStep: undefined });
      setChecked(false);
      setJustDone(true);
      setDraft('');
    }, STEP_DONE_MS);
  };

  // Submit passes the field's own text, which can be ahead of `draft`.
  const submitted = useRef(false);
  const save = (latest: string = draft) => {
    submitted.current = true;
    const text = latest.trim();
    if (text) {
      onUpdate({ nextStep: text });
      setJustDone(false);
    }
    setEditing(false);
  };

  const pill = [styles.pill, { backgroundColor: tint.fill }];

  if (step && !editing) {
    return (
      <View style={pill}>
        <Pressable
          testID="details-step-check"
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          accessibilityLabel="Mark next step done"
          onPress={check}
          hitSlop={10}
          style={[
            styles.checkbox,
            { borderColor: tint.text },
            checked && { backgroundColor: tint.text },
          ]}
        >
          {checked ? (
            <Feather name="check" size={14} color={tint.fill} />
          ) : null}
        </Pressable>
        <Pressable
          style={styles.pillTextWrap}
          onPress={() => {
            if (checked) return;
            setDraft(step);
            setEditing(true);
          }}
        >
          <Text
            style={[
              styles.pillText,
              { color: tint.text },
              checked && styles.struck,
            ]}
          >
            {step}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={pill}>
      <View
        style={[
          styles.checkbox,
          styles.checkboxIdle,
          { borderColor: tint.text },
        ]}
      />
      <DetailInput
        testID="details-step-input"
        value={draft}
        onChangeText={setDraft}
        placeholder={
          justDone ? "Nice. What's next?" : "What's one small thing to do next?"
        }
        // The tint's strong colour, softened so it reads as an invitation.
        placeholderTextColor={`${tint.text}99`}
        autoFocus={justDone || editing}
        onSubmitEditing={(event) => save(event.nativeEvent.text)}
        onFocus={() => {
          submitted.current = false;
          onFocus();
        }}
        onBlur={() => {
          if (editing && !submitted.current) save();
        }}
        style={[styles.pillText, styles.pillInput, { color: tint.text }]}
      />
    </View>
  );
}

function EditableRow({
  label,
  value,
  placeholder,
  theme,
  onFocus,
  onSave,
}: {
  label: string;
  value: string | undefined;
  placeholder: string;
  theme: Theme;
  onFocus(): void;
  onSave(value: string | undefined): void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const text = value?.trim() ?? '';

  // Submit and the blur after it both save; only the first one counts.
  const open = useRef(false);
  const save = (latest: string = draft) => {
    if (!open.current) return;
    open.current = false;
    const next = latest.trim();
    if (next !== text) onSave(next || undefined);
    setEditing(false);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${text || placeholder}`}
      onPress={() => {
        open.current = true;
        setDraft(text);
        setEditing(true);
      }}
      style={styles.row}
    >
      <Text style={[styles.rowLabel, { color: theme.textMuted }]}>{label}</Text>
      {editing ? (
        <DetailInput
          value={draft}
          onChangeText={setDraft}
          placeholder={placeholder}
          placeholderTextColor={theme.textMuted}
          autoFocus
          onFocus={onFocus}
          onSubmitEditing={(event) => save(event.nativeEvent.text)}
          onBlur={() => save()}
          style={[
            styles.rowValue,
            styles.rowInput,
            { color: theme.textPrimary },
          ]}
        />
      ) : (
        <Text
          style={[
            styles.rowValue,
            { color: text ? theme.textPrimary : theme.textMuted },
          ]}
        >
          {text || placeholder}
        </Text>
      )}
    </Pressable>
  );
}

function UpdateInput({
  theme,
  onFocus,
  onSave,
}: {
  theme: Theme;
  onFocus(): void;
  onSave(text: string): void;
}) {
  const [draft, setDraft] = useState('');
  return (
    <View
      style={[styles.updateInputWrap, { backgroundColor: theme.surfaceMuted }]}
    >
      <DetailInput
        testID="details-update-input"
        value={draft}
        onChangeText={setDraft}
        placeholder="Add an update"
        placeholderTextColor={theme.textMuted}
        onFocus={onFocus}
        onSubmitEditing={(event) => {
          const text = (event.nativeEvent.text ?? draft).trim();
          if (text) onSave(text);
          setDraft('');
        }}
        style={[styles.updateInput, { color: theme.textPrimary }]}
      />
    </View>
  );
}

function DetailInput(props: TextInputProps) {
  return (
    <TextInput
      returnKeyType="done"
      submitBehavior="blurAndSubmit"
      {...props}
      style={[props.style, webInput]}
    />
  );
}

const styles = StyleSheet.create({
  dim: {
    cursor: 'auto',
  },
  card: {
    position: 'absolute',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18)',
  },
  ghostFill: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  ghostLabel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
    textAlign: 'center',
  },
  content: {
    padding: CARD_PADDING,
    paddingTop: 18,
    gap: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '500',
    paddingTop: 4,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -6,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: -4,
  },
  track: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 3,
  },
  meta: {
    fontSize: 13,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxIdle: {
    opacity: 0.35,
    borderStyle: 'dashed',
  },
  pillTextWrap: {
    flex: 1,
    paddingVertical: 14,
  },
  pillText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
  },
  pillInput: {
    flex: 1,
    paddingVertical: 14,
  },
  struck: {
    textDecorationLine: 'line-through',
    opacity: 0.6,
  },
  rows: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: 12,
  },
  rowLabel: {
    width: 150,
    fontSize: 14,
    lineHeight: 18,
  },
  rowValue: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    paddingVertical: 12,
  },
  rowInput: {
    paddingHorizontal: 0,
  },
  update: {
    fontSize: 15,
    lineHeight: 21,
  },
  updateInputWrap: {
    borderRadius: 14,
    paddingHorizontal: 14,
    marginTop: 2,
  },
  updateInput: {
    fontSize: 15,
    minHeight: 44,
    paddingVertical: 12,
  },
  refine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
  },
  refineText: {
    fontSize: 13,
  },
});
