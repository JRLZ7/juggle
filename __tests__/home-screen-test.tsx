import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { Platform } from 'react-native';

import HomeScreen from '@/app/index';
import { type Goal, MAX_GOAL_LENGTH, TINT_ORDER } from '@/goals/goals';
import { localGoalStore } from '@/goals/storage';

const DAY = 24 * 60 * 60 * 1000;

function goal(id: string, text: string, overrides: Partial<Goal> = {}): Goal {
  return {
    id,
    text,
    createdAt: new Date(Date.now() - DAY).toISOString(),
    deadline: null,
    tint: 'purple',
    ...overrides,
  };
}

/** Renders home and gives the bubble field a size, as onLayout would. */
async function renderHome() {
  await render(<HomeScreen />);
  const field = await screen.findByTestId('bubble-field');
  await fireEvent.layout(field, { x: 0, y: 0, width: 900, height: 600 });
}

function bubbleIds(): string[] {
  return screen
    .queryAllByTestId(/^bubble-(?!field)/)
    .map((node) => node.props.testID as string);
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('HomeScreen', () => {
  it('shows the empty-state prompt and no bubbles for empty storage', async () => {
    await renderHome();
    expect(screen.getByText('What do you want to pursue?')).toBeOnTheScreen();
    expect(bubbleIds()).toEqual([]);
  });

  it('creates a goal bubble and clears the input', async () => {
    await renderHome();
    await fireEvent.changeText(
      screen.getByTestId('create-input'),
      'Learn CUDA',
    );
    await fireEvent.press(screen.getByTestId('create-submit'));
    expect(
      screen.getByRole('button', { name: 'Learn CUDA' }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('create-input').props.value).toBe('');
    expect(screen.queryByText('What do you want to pursue?')).toBeNull();
  });

  it('asks for text when submitting a blank goal', async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId('create-submit'));
    expect(screen.getByTestId('create-error')).toHaveTextContent(
      'Type a goal first',
    );
    expect(bubbleIds()).toEqual([]);
    expect(await localGoalStore.load()).toEqual([]);
  });

  it('fades bubbles that do not match the search and restores them on clear', async () => {
    await localGoalStore.save([
      goal('cuda', 'Learn CUDA basics'),
      goal('run', 'Run a half marathon', { tint: 'teal' }),
    ]);
    await renderHome();
    await fireEvent.changeText(screen.getByTestId('search-input'), 'cuda');
    expect(
      screen.getByTestId('bubble-run').props.accessibilityState.disabled,
    ).toBe(true);
    expect(
      screen.getByTestId('bubble-cuda').props.accessibilityState.disabled,
    ).toBe(false);

    await fireEvent.press(screen.getByLabelText('Clear search'));
    expect(screen.getByTestId('search-input').props.value).toBe('');
    expect(
      screen.getByTestId('bubble-run').props.accessibilityState.disabled,
    ).toBe(false);
    expect(
      screen.getByTestId('bubble-cuda').props.accessibilityState.disabled,
    ).toBe(false);
  });

  it('limits a max-length single-word goal to 3 lines', async () => {
    const word = 'x'.repeat(MAX_GOAL_LENGTH);
    await localGoalStore.save([goal('long', word)]);
    await renderHome();
    const label = within(screen.getByTestId('bubble-long')).getByText(word);
    expect(label.props.numberOfLines).toBe(3);
  });

  it('shows 12 bubbles on web and finds hidden goals through search', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const now = Date.now();
    // Newest first ranks highest among undated goals, so g13 ranks lowest.
    const goals = Array.from({ length: 14 }, (_, i) =>
      goal(`g${i}`, `Goal number ${i}`, {
        createdAt: new Date(now - (i + 1) * DAY).toISOString(),
        tint: TINT_ORDER[i % TINT_ORDER.length],
      }),
    );
    await localGoalStore.save(goals);
    await renderHome();
    expect(bubbleIds()).toHaveLength(12);
    expect(screen.getByTestId('more-goals')).toHaveTextContent(/^2 more goals/);
    expect(screen.queryByTestId('bubble-g13')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('search-input'), 'number 13');
    expect(screen.getByTestId('bubble-g13')).toBeOnTheScreen();
  });

  it('lists hidden goals when the more pill is pressed', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const now = Date.now();
    const goals = Array.from({ length: 13 }, (_, i) =>
      goal(`g${i}`, `Goal number ${i}`, {
        createdAt: new Date(now - (i + 1) * DAY).toISOString(),
      }),
    );
    await localGoalStore.save(goals);
    await renderHome();
    expect(screen.queryByText('Goal number 12')).toBeNull();
    await fireEvent.press(screen.getByTestId('more-goals'));
    expect(screen.getByText('Goal number 12')).toBeOnTheScreen();
  });

  it('labels an overdue goal', async () => {
    await localGoalStore.save([
      goal('late', 'File taxes', {
        deadline: new Date(Date.now() - DAY).toISOString(),
      }),
    ]);
    await renderHome();
    expect(
      within(screen.getByTestId('bubble-late')).getByText('Overdue'),
    ).toBeOnTheScreen();
  });
});
