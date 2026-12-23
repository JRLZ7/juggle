import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import { GoalDetailsCard } from '@/components/goal-details';
import { type Goal, updateGoal } from '@/goals/goals';

const NOW = new Date(2026, 11, 23, 12);
const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) =>
  new Date(NOW.getTime() - days * DAY).toISOString();

const fresh: Goal = {
  id: 'g',
  text: 'Learn guitar',
  createdAt: ago(5),
  deadline: null,
  tint: 'purple',
};

function Host({ initial }: { initial: Goal }) {
  const [goals, setGoals] = useState([initial]);
  const focus = useSharedValue(0);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <GoalDetailsCard
        goal={goals[0] as Goal}
        origin={{ x: 100, y: 100, diameter: 80, fontSize: 13 }}
        focus={focus}
        now={NOW}
        onUpdate={(id, patch) =>
          setGoals((list) => updateGoal(list, id, patch))
        }
        onClosed={() => {}}
      />
    </GestureHandlerRootView>
  );
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
});
afterEach(() => {
  jest.useRealTimers();
});

it('shows an empty progress bar on a goal without steps', async () => {
  await render(<Host initial={fresh} />);
  expect(screen.getByTestId('details-progress')).toHaveProp(
    'accessibilityLabel',
    'No steps yet',
  );
  expect(screen.queryByTestId('details-time-marker')).toBeNull();
});

it('marks how much of the time has passed', async () => {
  await render(<Host initial={{ ...fresh, deadline: ago(-5) }} />);
  const marker = screen.getByTestId('details-time-marker');
  expect(StyleSheet.flatten(marker.props.style).left).toBe('50%');
});

it('opens a finished step with a plain tap', async () => {
  await render(
    <Host
      initial={{
        ...fresh,
        history: [
          { id: 'a', text: 'Buy strings', doneAt: ago(1) },
          { id: 'b', text: 'Tune it', doneAt: ago(1) },
        ],
      }}
    />,
  );
  expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
  expect(screen.getAllByText('Yesterday')).toHaveLength(2);
  await fireEvent.press(screen.getAllByTestId('history-entry')[0] as never);
  expect(screen.getByTestId('step-panel')).toBeOnTheScreen();
});

it('takes a finished step back with Undo', async () => {
  await render(
    <Host
      initial={{
        ...fresh,
        steps: [{ id: 's', text: 'Tune it', createdAt: ago(2), order: 0 }],
      }}
    />,
  );
  await fireEvent.press(screen.getByTestId('step-check'));
  await act(async () => jest.advanceTimersByTime(700));
  expect(screen.queryByTestId('step-row')).toBeNull();
  expect(screen.getByTestId('how-input')).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('details-undo'));
  expect(screen.getByTestId('step-row')).toBeOnTheScreen();
  expect(screen.queryByTestId('history-entry')).toBeNull();
  expect(screen.queryByTestId('how-input')).toBeNull();
});
