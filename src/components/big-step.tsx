import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  type ComponentRef,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  type GestureResponderEvent,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { CheckPop } from '@/components/check-pop';
import { confettiFrom } from '@/components/confetti';
import { resourceIcon } from '@/components/details/step-panel';
import { menuTriggerProps, PANEL_PRESS_MS } from '@/components/goal-menu';
import { dueLabel } from '@/goals/due';
import type { Goal, Step } from '@/goals/goals';
import { resourceTitle } from '@/goals/resources';
import { useTheme } from '@/theme/tokens';

/** How long Done shows its check before the step moves on. */
const FINISH_MS = 420;

/**
 * The one step to do next, shown big: what it is, the link it needs and a
 * Done button. Used on a goal's card and at the top of Today.
 */
export function BigStepCard({
  goal,
  step,
  chosen,
  now,
  showGoal = false,
  onFinish,
  onOpen,
  onClearFocus,
  doneRef,
  testID = 'big-step',
}: {
  goal: Goal;
  step: Step;
  /** The person picked it as their focus, rather than it being next. */
  chosen: boolean;
  now: Date;
  showGoal?: boolean;
  onFinish(): void;
  onOpen?(event?: GestureResponderEvent): void;
  onClearFocus?(): void;
  /** The Done button, for confetti when a key finishes the step. */
  doneRef?: Ref<ComponentRef<typeof View>>;
  testID?: string;
}) {
  const theme = useTheme();
  const tint = theme.tints[goal.tint];
  const reducedMotion = useReducedMotion();
  // The id of the step just ticked, so a new step never shows it.
  const [ticked, setTicked] = useState<string | null>(null);
  const done = ticked === step.id;
  const button = useRef<ComponentRef<typeof View>>(null);
  useImperativeHandle(
    doneRef,
    () => button.current as ComponentRef<typeof View>,
  );
  const waiting = useRef<{
    timer: ReturnType<typeof setTimeout>;
    run(): void;
  } | null>(null);
  // Leaving during the check still finishes the step.
  useEffect(
    () => () => {
      if (!waiting.current) return;
      clearTimeout(waiting.current.timer);
      waiting.current.run();
    },
    [],
  );

  const finish = () => {
    if (waiting.current) return;
    if (reducedMotion) {
      onFinish();
      return;
    }
    confettiFrom(button.current, goal.tint);
    setTicked(step.id);
    const run = () => {
      waiting.current = null;
      setTicked(null);
      onFinish();
    };
    waiting.current = { timer: setTimeout(run, FINISH_MS), run };
  };

  const due = dueLabel(step, now);
  const milestone = goal.milestones?.find((m) => m.id === step.milestoneId);
  // On the Today board (the one that names the goal), "Today" says nothing new.
  const day = showGoal && due === 'Today' ? null : due;
  const line = [chosen ? 'Focus' : 'Next step', day, showGoal && goal.text]
    .filter(Boolean)
    .join(' · ');
  const resources = step.resources ?? [];
  const link = resources.find((resource) => resource.url);
  const more = resources.length - 1;

  return (
    <View testID={testID} style={[styles.card, { backgroundColor: tint.fill }]}>
      <Pressable
        testID={`${testID}-body`}
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={`${line}: ${step.text}`}
        disabled={!onOpen}
        {...menuTriggerProps(
          () => onOpen?.(),
          (event) => onOpen?.(event as GestureResponderEvent | undefined),
          PANEL_PRESS_MS,
        )}
        style={({ pressed }) => [
          styles.body,
          onClearFocus && chosen && styles.bodyWithClear,
          pressed && styles.pressed,
        ]}
      >
        <Text numberOfLines={1} style={[styles.line, { color: tint.text }]}>
          {line}
        </Text>
        <Text numberOfLines={3} style={[styles.text, { color: tint.text }]}>
          {step.text}
        </Text>
        {milestone ? (
          <Text
            numberOfLines={1}
            style={[styles.milestone, { color: tint.text }]}
          >
            {milestone.title}
          </Text>
        ) : null}
      </Pressable>
      {chosen && onClearFocus ? (
        <Pressable
          testID={`${testID}-clear`}
          accessibilityRole="button"
          accessibilityLabel="Stop focusing"
          onPress={onClearFocus}
          hitSlop={8}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <Feather name="x" size={17} color={tint.text} />
        </Pressable>
      ) : null}
      {link?.url ? (
        <Pressable
          testID={`${testID}-link`}
          accessibilityRole="link"
          accessibilityLabel={`Open ${resourceTitle(link)}`}
          onPress={() => {
            Linking.openURL(link.url ?? '').catch(() => {});
          }}
          hitSlop={4}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
        >
          <Ionicons name={resourceIcon(link)} size={15} color={tint.text} />
          <Text
            numberOfLines={1}
            style={[styles.linkText, { color: tint.text }]}
          >
            {resourceTitle(link)}
          </Text>
          {more > 0 ? (
            <Text style={[styles.more, { color: tint.text }]}>+{more}</Text>
          ) : null}
        </Pressable>
      ) : null}
      <Pressable
        ref={button}
        testID={`${testID}-done`}
        accessibilityRole="button"
        accessibilityLabel={`Finish ${step.text}`}
        onPress={finish}
        style={({ pressed }) => [
          styles.done,
          { backgroundColor: tint.text },
          pressed && styles.pressed,
        ]}
      >
        {done ? (
          <CheckPop done>
            <Feather name="check" size={19} color={tint.fill} />
          </CheckPop>
        ) : (
          <Text style={[styles.doneText, { color: tint.fill }]}>Done</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  body: {
    gap: 4,
  },
  bodyWithClear: {
    paddingRight: 28,
  },
  pressed: {
    opacity: 0.7,
  },
  line: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    opacity: 0.8,
  },
  text: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '500',
  },
  milestone: {
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.8,
  },
  clear: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: 7,
  },
  linkText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
  more: {
    fontSize: 13,
    opacity: 0.8,
  },
  done: {
    height: 44,
    borderRadius: 22,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
