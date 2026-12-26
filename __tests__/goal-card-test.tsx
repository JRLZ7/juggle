import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import { GoalDetailsCard } from '@/components/goal-details';
import { finishGoal, type Goal, updateGoal } from '@/goals/goals';
import { setFocusStep, undoFinishGoal } from '@/goals/plan';
import { lightTheme } from '@/theme/tokens';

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
        onToggleFocus={jest.fn()}
        onFocusStep={(id) => setGoals((list) => setFocusStep(list, id, NOW))}
        onDone={() => setGoals((list) => finishGoal(list, initial.id, NOW))}
        onReopen={(before) =>
          setGoals((list) => undoFinishGoal(list, initial.id, NOW, before))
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

it('shows no time bar without a deadline', async () => {
  await render(<Host initial={fresh} />);
  expect(screen.getByText('No deadline')).toBeOnTheScreen();
  expect(screen.queryByTestId('details-time')).toBeNull();
  expect(screen.queryByTestId('details-days-left')).toBeNull();
});

const barFill = () =>
  StyleSheet.flatten(screen.getByTestId('details-time-passed').props.style);

it('fills the bar by days passed, not by steps finished', async () => {
  await render(
    <Host
      initial={{
        ...fresh,
        deadline: ago(-5),
        history: [{ id: 'a', text: 'Buy strings', doneAt: ago(1) }],
      }}
    />,
  );
  expect(barFill().width).toBe('50%');
  expect(barFill().backgroundColor).toBe(lightTheme.tints.purple.text);
  expect(screen.getByText('5 days left')).toBeOnTheScreen();
});

it('grays the bar out once the goal is overdue', async () => {
  await render(<Host initial={{ ...fresh, deadline: ago(3) }} />);
  expect(barFill().width).toBe('100%');
  expect(barFill().backgroundColor).toBe(lightTheme.textMuted);
  expect(screen.getByText('3 days over')).toBeOnTheScreen();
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
  await fireEvent.press(screen.getByTestId('tab-history'));
  expect(screen.getAllByTestId('history-entry')).toHaveLength(2);
  expect(screen.getAllByText('Yesterday')).toHaveLength(2);
  await fireEvent.press(screen.getAllByTestId('history-entry')[0] as never);
  expect(screen.getByTestId('step-panel')).toBeOnTheScreen();
});

describe('history views', () => {
  const started: Goal = {
    ...fresh,
    createdAt: new Date(2026, 10, 10, 12).toISOString(),
    deadline: new Date(2027, 0, 14, 12).toISOString(),
    history: [
      {
        id: 'a',
        text: 'Buy strings',
        doneAt: new Date(2026, 10, 12, 12).toISOString(),
      },
      { id: 'b', text: 'Tune it', doneAt: ago(2) },
    ],
  };
  const open = async (view: string, goal = started) => {
    await render(<Host initial={goal} />);
    await fireEvent.press(screen.getByTestId('tab-history'));
    await fireEvent.press(screen.getByTestId(`history-view-${view}`));
  };
  const period = () => screen.getByTestId('history-period');

  it('starts on the current week and lists the day tapped', async () => {
    await open('week');
    expect(period()).toHaveTextContent('Dec 20 to 26');
    expect(screen.getByText('Tune it')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('history-block-2026-12-22'));
    expect(screen.getByText('Nothing finished')).toBeOnTheScreen();
  });

  it('adds a step to a past day, and not to one ahead', async () => {
    await open('month');
    await fireEvent.press(screen.getByTestId('history-block-2026-12-22'));
    await fireEvent.press(screen.getByTestId('history-add'));
    await fireEvent.changeText(
      screen.getByTestId('entry-text-input'),
      'Learn a chord',
    );
    await fireEvent.press(screen.getByTestId('entry-save'));
    expect(screen.queryByTestId('entry-form')).toBeNull();
    screen.getByText('Learn a chord');
    expect(screen.getByTestId('history-block-2026-12-22')).toHaveProp(
      'accessibilityLabel',
      'December 22, 1 finished',
    );
    expect(screen.getByTestId('history-period-count')).toHaveTextContent(
      '2 finished',
    );
    await fireEvent.press(screen.getByTestId('history-block-2026-12-24'));
    expect(screen.queryByTestId('history-add')).toBeNull();
  });

  it('goes back by month, no further than the goal does', async () => {
    await open('month');
    expect(period()).toHaveTextContent('December 2026');
    await fireEvent.press(screen.getByTestId('history-earlier'));
    expect(period()).toHaveTextContent('November 2026');
    await fireEvent.press(screen.getByText('Buy strings'));
    expect(screen.getByTestId('step-panel')).toBeOnTheScreen();
    expect(screen.getByTestId('history-earlier')).toBeDisabled();
  });

  it('covers the years from start to deadline and opens a month', async () => {
    await open('year');
    expect(period()).toHaveTextContent('2026');
    expect(screen.getByTestId('history-earlier')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('history-later'));
    expect(period()).toHaveTextContent('2027');
    expect(screen.getByTestId('history-later')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('history-earlier'));
    await fireEvent.press(screen.getByTestId('history-month-2026-11'));
    expect(period()).toHaveTextContent('November 2026');
  });

  it('has every view on a goal made today', async () => {
    await open('year', { ...fresh, createdAt: ago(0) });
    expect(period()).toHaveTextContent('2026');
    expect(screen.getByTestId('history-later')).toBeDisabled();
  });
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
  await fireEvent.press(screen.getByTestId('big-step-done'));
  await act(async () => jest.advanceTimersByTime(500));
  expect(screen.queryByTestId('big-step')).toBeNull();
  expect(screen.getByTestId('how-input')).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('details-undo'));
  expect(screen.getByTestId('big-step')).toBeOnTheScreen();
  expect(screen.queryByTestId('how-input')).toBeNull();
});

const step = (id: string, text: string, order: number, due?: string) => ({
  id,
  text,
  order,
  createdAt: ago(2),
  ...(due ? { due } : null),
});

it('groups the plan by day, next step first, and trims Later', async () => {
  await render(
    <Host
      initial={{
        ...fresh,
        steps: [
          step('a', 'Tune it', 0, ago(0)),
          step('b', 'Learn a chord', 1, ago(1)),
          step('c', 'Book a lesson', 2, ago(-2)),
          ...['d', 'e', 'f', 'g', 'h'].map((id, i) => step(id, id, 3 + i)),
        ],
      }}
    />,
  );
  // The missed step comes first, so it is the big one.
  expect(screen.getByTestId('big-step')).toHaveTextContent(/Learn a chord/);
  expect(screen.getByTestId('plan-today')).toHaveTextContent(/Tune it/);
  expect(screen.getByTestId('plan-week')).toHaveTextContent(/Book a lesson/);
  expect(screen.getAllByTestId('step-row')).toHaveLength(5);
  await fireEvent.press(screen.getByTestId('plan-more-later'));
  expect(screen.getAllByTestId('step-row')).toHaveLength(7);
});

it('folds every group after three steps, each on its own', async () => {
  const many = (name: string, from: number, due?: string) =>
    [0, 1, 2, 3, 4].map((i) =>
      step(`${name}${i}`, `${name}${i}`, from + i, due),
    );
  await render(
    <Host
      initial={{
        ...fresh,
        steps: [
          ...many('now', 0, ago(0)),
          ...many('soon', 5, ago(-2)),
          ...many('some', 10),
        ],
      }}
    />,
  );
  // One step of today is the big one.
  expect(screen.getByTestId('plan-more-today')).toHaveTextContent(
    /^See 1 more/,
  );
  expect(screen.getByTestId('plan-more-week')).toHaveTextContent(/^See 2 more/);
  expect(screen.getAllByTestId('step-row')).toHaveLength(9);

  await fireEvent.press(screen.getByTestId('plan-more-week'));
  expect(screen.getByTestId('plan-more-week')).toHaveTextContent(/^Show less/);
  expect(screen.getByTestId('plan-more-week')).toBeExpanded();
  expect(screen.getByTestId('plan-more-today')).toBeCollapsed();
  expect(screen.getAllByTestId('step-row')).toHaveLength(11);

  // A ticked step stays until it moves to history, even when folded away.
  await fireEvent.press(screen.getByLabelText('Finish soon4'));
  await fireEvent.press(screen.getByTestId('plan-more-week'));
  expect(screen.getByLabelText('Finish soon4')).toBeChecked();
  expect(screen.getByTestId('plan-more-week')).toHaveTextContent(/^See 1 more/);
  await act(async () => jest.advanceTimersByTime(700));
  expect(screen.queryByLabelText('Finish soon4')).toBeNull();
  expect(screen.getByTestId('plan-more-week')).toHaveTextContent(/^See 1 more/);

  // What is left on a done goal folds the same way.
  await fireEvent.press(screen.getByTestId('goal-check'));
  expect(screen.getAllByTestId('step-row')).toHaveLength(3);
  expect(screen.getByTestId('plan-more-later')).toHaveTextContent(
    /^See 11 more/,
  );
});

it('makes a step from today the focus, and clears it', async () => {
  await render(
    <Host
      initial={{
        ...fresh,
        steps: [
          step('a', 'Tune it', 0, ago(0)),
          step('b', 'Learn a chord', 1, ago(0)),
        ],
      }}
    />,
  );
  await fireEvent.press(screen.getByTestId('step-focus'));
  expect(screen.getByTestId('big-step')).toHaveTextContent(
    /Focus · Today.*Learn a chord/,
  );
  await fireEvent.press(screen.getByTestId('big-step-clear'));
  expect(screen.getByTestId('big-step')).toHaveTextContent(
    /Next step · Today.*Tune it/,
  );
});

it('reads the day of a new step, unless it is turned down', async () => {
  await render(
    <Host initial={{ ...fresh, steps: [step('a', 'Tune it', 0, ago(0))] }} />,
  );
  const add = screen.getByTestId('step-add-input');
  await fireEvent.changeText(add, 'call mentor tomorrow');
  expect(screen.getByTestId('step-add-due')).toHaveTextContent(/Tomorrow/);
  await fireEvent(add, 'submitEditing', {
    nativeEvent: { text: 'call mentor tomorrow' },
  });
  expect(screen.getByTestId('plan-week')).toHaveTextContent(
    /call mentor.*Tomorrow/,
  );

  await act(async () => jest.advanceTimersByTime(1500));
  await fireEvent.changeText(add, 'write a song called tomorrow');
  await fireEvent.press(screen.getByTestId('step-add-due'));
  expect(screen.queryByTestId('step-add-due')).toBeNull();
  await fireEvent(add, 'submitEditing', {
    nativeEvent: { text: 'write a song called tomorrow' },
  });
  expect(screen.getByTestId('plan-later')).toHaveTextContent(
    /write a song called tomorrow/,
  );
});

it('changes when a step is planned from its panel', async () => {
  await render(
    <Host
      initial={{
        ...fresh,
        steps: [
          step('a', 'Tune it', 0, ago(0)),
          step('b', 'Learn a chord', 1, ago(0)),
        ],
      }}
    />,
  );
  await fireEvent.press(screen.getByText('Learn a chord'));
  await fireEvent.press(screen.getByTestId('when-later'));
  expect(screen.getByTestId('plan-later')).toHaveTextContent(/Learn a chord/);
  await fireEvent.changeText(screen.getByTestId('when-input'), 'fri');
  await fireEvent.press(screen.getByTestId('when-suggestion'));
  expect(screen.getByTestId('plan-week')).toHaveTextContent(
    /Learn a chord.*Fri/,
  );
});

it('keeps notes typed right before switching tabs', async () => {
  await render(<Host initial={fresh} />);
  await fireEvent.press(screen.getByTestId('tab-notes'));
  await fireEvent.changeText(screen.getByTestId('details-notes'), 'Mondays');
  await fireEvent.press(screen.getByTestId('tab-plan'));
  await fireEvent.press(screen.getByTestId('tab-notes'));
  expect(screen.getByTestId('details-notes')).toHaveProp('value', 'Mondays');
});

it("asks what's next once every step is finished", async () => {
  await render(
    <Host
      initial={{
        ...fresh,
        history: [{ id: 'a', text: 'Buy strings', doneAt: ago(1) }],
      }}
    />,
  );
  screen.getByText("What's next, or is it done?");
  // Offered once, in the question itself.
  expect(screen.getAllByText('Mark goal as done')).toHaveLength(1);
});

it('can mark a goal as done while steps are left, and open it again', async () => {
  await render(
    <Host initial={{ ...fresh, steps: [step('s', 'Tune it', 0, ago(0))] }} />,
  );
  await fireEvent.press(screen.getByTestId('goal-check'));
  screen.getByText('Goal done');
  screen.getByText('Finished Dec 23');
  screen.getByText('Left unfinished');
  expect(screen.queryByTestId('big-step')).toBeNull();
  expect(screen.queryByTestId('step-add-input')).toBeNull();
  await fireEvent.press(screen.getByTestId('goal-reopen'));
  screen.getByTestId('big-step');
  expect(screen.queryByText('Goal done')).toBeNull();
  expect(screen.getByTestId('goal-check')).not.toBeChecked();
});

it('does not ask what is next on a goal that never had steps', async () => {
  await render(<Host initial={fresh} />);
  expect(screen.queryByText("What's next, or is it done?")).toBeNull();
  screen.getByTestId('goal-check');
});

it('ticks the goal off beside its name from any tab, and unticks it', async () => {
  await render(
    <Host initial={{ ...fresh, steps: [step('s', 'Tune it', 0, ago(0))] }} />,
  );
  await fireEvent.press(screen.getByTestId('tab-notes'));
  await fireEvent.changeText(screen.getByTestId('details-notes'), 'Hard one');
  await fireEvent.press(screen.getByTestId('goal-check'));
  // Back on Plan, where it says so.
  screen.getByText('Goal done');
  expect(screen.getByTestId('goal-check')).toBeChecked();
  await fireEvent.press(screen.getByTestId('goal-check'));
  screen.getByTestId('big-step');
  await fireEvent.press(screen.getByTestId('tab-notes'));
  expect(screen.getByTestId('details-notes')).toHaveProp('value', 'Hard one');
});
