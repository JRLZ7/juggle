import {
  Button,
  Circle,
  HStack,
  Image,
  Spacer,
  Text,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetProps } from './next-steps';

/**
 * The step to do now, on the home screen. It runs by itself, outside the app,
 * so everything it uses has to be inside this function.
 */
const NextStep = (props: WidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const now = Date.now();
  const dark = environment.colorScheme === 'dark';
  const ink = dark ? '#F2F2F3' : '#1D1D1F';
  const quiet = dark ? '#A8A8AE' : '#5F5F64';
  const muted = dark ? '#26262A' : '#F1F1EF';
  const wide = environment.widgetFamily === 'systemMedium';

  const started = (props.days ?? []).filter((day) => day.from <= now);
  const day = started[started.length - 1];
  const ticks = props.ticks ?? [];
  const isTicked = (id: string) => ticks.some((tick) => tick.stepId === id);
  const steps = day ? day.steps : [];
  const left = steps.filter((step) => !isTicked(step.id));
  // The arrow goes through today's steps, and around to the first again.
  const at = Math.max(
    0,
    left.findIndex(({ id }) => id === props.shown),
  );
  const step = left[at];
  const next = left.length > 1 ? left[(at + 1) % left.length] : undefined;
  const ticked = steps.length - left.length;
  const done = (day ? day.done : 0) + ticked;
  // The small widget has room for a few characters, as the bubbles do.
  const total = (day ? day.done : 0) + steps.length;
  // A step for spare time is not part of the day's count.
  const count =
    day && !day.spare && steps.length > 0
      ? wide || !step
        ? `${done} of ${total} today`
        : `${done}/${total}`
      : step
        ? wide
          ? 'If you have time'
          : 'Any time'
        : done > 0
          ? `${done} done today`
          : '';
  const title = step
    ? step.text
    : steps.length > 0 || done > 0
      ? 'Done for today'
      : 'What is your next step?';

  return (
    <VStack
      alignment="leading"
      spacing={3}
      modifiers={[
        containerBackground(dark ? '#1C1C1F' : '#FFFFFF', 'widget'),
        widgetURL(step ? `juggle:///?goal=${step.goalId}` : 'juggle:///'),
      ]}
    >
      {step ? (
        <Text
          modifiers={[font({ size: 13 }), foregroundStyle(quiet), lineLimit(1)]}
        >
          {step.goal}
        </Text>
      ) : null}
      <Text
        modifiers={[
          font({ size: wide ? 19 : 17, weight: 'semibold' }),
          foregroundStyle(ink),
          lineLimit(wide ? 2 : 3),
        ]}
      >
        {title}
      </Text>
      <Spacer />
      <HStack spacing={10}>
        <Text
          modifiers={[font({ size: 13 }), foregroundStyle(quiet), lineLimit(1)]}
        >
          {count}
        </Text>
        <Spacer />
        {step && next ? (
          <Button
            target="next"
            modifiers={[buttonStyle('plain'), accessibilityLabel('Next step')]}
            onPress={() => ({ shown: next.id })}
          >
            <ZStack modifiers={[frame({ width: 34, height: 34 })]}>
              <Circle modifiers={[foregroundStyle(muted)]} />
              <Image systemName="chevron.right" size={14} color={ink} />
            </ZStack>
          </Button>
        ) : null}
        {step ? (
          <Button
            target="tick"
            modifiers={[
              buttonStyle('plain'),
              accessibilityLabel(`Finish ${step.text}`),
            ]}
            onPress={() => ({
              ticks: [
                ...ticks,
                { stepId: step.id, goalId: step.goalId, at: Date.now() },
              ],
              shown: next ? next.id : '',
            })}
          >
            <Image
              systemName="circle"
              size={34}
              color={dark ? step.dark : step.light}
            />
          </Button>
        ) : null}
      </HStack>
    </VStack>
  );
};

export default createWidget<WidgetProps>('NextStep', NextStep, {
  days: [],
  ticks: [],
});
