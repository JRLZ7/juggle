import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { getAnimatedStyle, useReducedMotion } from 'react-native-reanimated';

import HomeScreen from '@/app/index';
import { BUBBLE_OVERHANG } from '@/components/bubble';
import { type Goal, MAX_GOAL_LENGTH, TINT_ORDER } from '@/goals/goals';
import { localGoalStore } from '@/goals/storage';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  // Jest 30's restoreMocks leaves plain jest.fn() mocks alone, so each test
  // sets this in beforeEach.
  return { ...actual, __esModule: true, useReducedMotion: jest.fn() };
});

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
async function renderHome(width = 900, height = 600) {
  // The app layout provides the gesture root the create sheet needs.
  await render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HomeScreen />
    </GestureHandlerRootView>,
  );
  const field = await screen.findByTestId('bubble-field');
  await fireEvent.layout(field, { x: 0, y: 0, width, height });
}

/** The animated wrapper that positions, sizes, fades and drifts a bubble. */
function bubbleStyle(id: string) {
  const wrapper = screen.getByTestId(`bubble-${id}`).parent;
  if (!wrapper) throw new Error(`No wrapper for bubble ${id}`);
  return StyleSheet.flatten(wrapper.props.style) as { width: number };
}

/** Current animated values of a bubble's wrapper. */
function motion(id: string): { opacity: number; translateY: number } {
  const wrapper = screen.getByTestId(`bubble-${id}`).parent;
  if (!wrapper) throw new Error(`No wrapper for bubble ${id}`);
  // The package types resolve to the web no-op; jest runs the native one.
  const readStyle = getAnimatedStyle as unknown as (node: unknown) => unknown;
  const style = readStyle(wrapper) as {
    opacity?: number;
    transform?: { translateY?: number }[];
  };
  return {
    opacity: style.opacity ?? 1,
    translateY: style.transform?.[0]?.translateY ?? 0,
  };
}

function bubbleIds(): string[] {
  return screen
    .queryAllByTestId(/^bubble-(?!field)/)
    .map((node) => node.props.testID as string);
}

beforeEach(async () => {
  jest.mocked(useReducedMotion).mockReturnValue(false);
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

  it('shows 8 bubbles on native and counts the rest', async () => {
    const now = Date.now();
    const goals = Array.from({ length: 10 }, (_, i) =>
      goal(`g${i}`, `Goal number ${i}`, {
        createdAt: new Date(now - (i + 1) * DAY).toISOString(),
      }),
    );
    await localGoalStore.save(goals);
    await renderHome();
    expect(Platform.OS).toBe('ios');
    expect(bubbleIds()).toHaveLength(8);
    expect(screen.getByTestId('more-goals')).toHaveTextContent(/^2 more goals/);
  });

  it('closes the hidden list when nothing is hidden any more', async () => {
    const now = Date.now();
    const goals = Array.from({ length: 9 }, (_, i) =>
      goal(`g${i}`, `Goal number ${i}`, {
        createdAt: new Date(now - (i + 1) * DAY).toISOString(),
      }),
    );
    await localGoalStore.save(goals);
    await renderHome();
    await fireEvent.press(screen.getByTestId('more-goals'));
    expect(screen.getByTestId('more-goal-g8')).toBeOnTheScreen();

    // Searching surfaces the one hidden goal, so the pill goes away.
    await fireEvent.changeText(screen.getByTestId('search-input'), 'number 8');
    expect(screen.queryByTestId('more-goals')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Clear search'));
    expect(screen.getByTestId('more-goals')).toBeOnTheScreen();
    expect(screen.queryByTestId('more-goal-g8')).toBeNull();
  });

  it('ignores presses on a faded bubble', async () => {
    await localGoalStore.save([
      goal('cuda', 'Learn CUDA basics'),
      goal('run', 'Run a half marathon', { tint: 'teal' }),
    ]);
    await renderHome();
    await fireEvent.changeText(screen.getByTestId('search-input'), 'cuda');
    await fireEvent.press(screen.getByTestId('bubble-run'));
    await fireEvent.press(screen.getByLabelText('Clear search'));
    expect(
      screen.getByTestId('bubble-run').props.accessibilityState.selected,
    ).toBe(false);

    await fireEvent.press(screen.getByTestId('bubble-run'));
    expect(
      screen.getByTestId('bubble-run').props.accessibilityState.selected,
    ).toBe(true);
  });

  it('resets the deadline chip to no deadline after creating', async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId('chip-1w'));
    expect(
      screen.getByTestId('chip-1w').props.accessibilityState.selected,
    ).toBe(true);
    await fireEvent.changeText(screen.getByTestId('create-input'), 'Ship it');
    await fireEvent.press(screen.getByTestId('create-submit'));

    const [saved] = await localGoalStore.load();
    expect(saved?.deadline).not.toBeNull();
    expect(
      screen.getByTestId('chip-none').props.accessibilityState.selected,
    ).toBe(true);
    expect(
      screen.getByTestId('chip-1w').props.accessibilityState.selected,
    ).toBe(false);
  });

  it('renders an overdue goal at full size in a phone-sized field', async () => {
    await localGoalStore.save([
      goal('late', 'File taxes', {
        deadline: new Date(Date.now() - DAY).toISOString(),
      }),
      goal('calm', 'Read more'),
    ]);
    await renderHome(335, 480);
    expect(bubbleStyle('late').width).toBe(128);
    expect(bubbleStyle('calm').width).toBe(84);
  });

  it('enlarges bubbles in a roomy desktop field', async () => {
    await localGoalStore.save([goal('calm', 'Read more')]);
    await renderHome(1240, 420);
    expect(bubbleStyle('calm').width).toBeGreaterThan(84 * 1.4);
    expect(bubbleStyle('calm').width).toBeLessThanOrEqual(84 * 1.6);
  });

  describe('rename and delete', () => {
    const pair = [
      goal('cuda', 'Learn CUDA'),
      goal('run', 'Run a half marathon', { tint: 'teal' }),
    ];

    it('opens the goal menu on a 450ms long-press', async () => {
      await localGoalStore.save(pair);
      await renderHome();
      expect(screen.queryByTestId('goal-menu-rename')).toBeNull();
      await fireEvent(screen.getByTestId('bubble-cuda'), 'longPress');
      expect(screen.getByTestId('goal-menu-rename')).toBeOnTheScreen();
      expect(screen.getByTestId('goal-menu-delete')).toBeOnTheScreen();
    });

    it('opens the goal menu on right-click and keeps the browser menu away', async () => {
      jest.replaceProperty(Platform, 'OS', 'web');
      await localGoalStore.save(pair);
      await renderHome();
      const preventDefault = jest.fn();
      await fireEvent(screen.getByTestId('bubble-cuda'), 'contextMenu', {
        preventDefault,
      });
      expect(preventDefault).toHaveBeenCalled();
      expect(screen.getByTestId('goal-menu-rename')).toBeOnTheScreen();
    });

    it('opens the menu on a faded bubble during a search without selecting it', async () => {
      jest.replaceProperty(Platform, 'OS', 'web');
      await localGoalStore.save(pair);
      await renderHome();
      await fireEvent.changeText(screen.getByTestId('search-input'), 'cuda');
      const preventDefault = jest.fn();
      await fireEvent(screen.getByTestId('bubble-run'), 'contextMenu', {
        preventDefault,
      });
      expect(preventDefault).toHaveBeenCalled();
      expect(screen.getByTestId('goal-menu-rename')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('goal-menu-backdrop'));
      await fireEvent(screen.getByTestId('bubble-run'), 'longPress');
      expect(screen.getByTestId('goal-menu-rename')).toBeOnTheScreen();
      expect(
        screen.getByTestId('bubble-run').props.accessibilityState.selected,
      ).toBe(false);
    });

    it('removes a deleted selected goal and leaves nothing selected', async () => {
      await localGoalStore.save(pair);
      await renderHome();
      await fireEvent.press(screen.getByTestId('bubble-cuda'));
      expect(
        screen.getByTestId('bubble-cuda').props.accessibilityState.selected,
      ).toBe(true);
      await fireEvent(screen.getByTestId('bubble-cuda'), 'longPress');
      await fireEvent.press(screen.getByTestId('goal-menu-delete'));
      await fireEvent.press(screen.getByTestId('confirm-delete'));
      expect(screen.queryByTestId('bubble-cuda')).toBeNull();
      expect(screen.queryByTestId('goal-menu-rename')).toBeNull();
      expect(
        screen.getByTestId('bubble-run').props.accessibilityState.selected,
      ).toBe(false);
      expect((await localGoalStore.load()).map((g) => g.id)).toEqual(['run']);
    });

    it('keeps the search filter when a goal is renamed', async () => {
      await localGoalStore.save(pair);
      await renderHome();
      await fireEvent.changeText(screen.getByTestId('search-input'), 'cuda');
      await fireEvent(screen.getByTestId('bubble-cuda'), 'longPress');
      await fireEvent.press(screen.getByTestId('goal-menu-rename'));
      await fireEvent.changeText(screen.getByTestId('rename-input'), 'Run');
      await fireEvent.press(screen.getByTestId('rename-save'));
      expect(
        screen.getByTestId('bubble-cuda').props.accessibilityState.disabled,
      ).toBe(true);
      expect(screen.getByLabelText('Run')).toBeOnTheScreen();
      expect((await localGoalStore.load())[0]?.text).toBe('Run');
    });

    async function renderWithHiddenGoal() {
      const now = Date.now();
      const goals = Array.from({ length: 9 }, (_, i) =>
        goal(`g${i}`, `Goal number ${i}`, {
          createdAt: new Date(now - (i + 1) * DAY).toISOString(),
        }),
      );
      await localGoalStore.save(goals);
      await renderHome();
      await fireEvent.press(screen.getByTestId('more-goals'));
    }

    it('selecting a hidden goal from the list shows it as a bubble', async () => {
      await renderWithHiddenGoal();
      expect(screen.queryByTestId('bubble-g8')).toBeNull();
      await fireEvent.press(screen.getByTestId('more-goal-g8'));
      expect(
        screen.getByTestId('bubble-g8').props.accessibilityState.selected,
      ).toBe(true);
      expect(bubbleIds()).toHaveLength(8);
      expect(screen.getByTestId('more-goals')).toHaveTextContent(
        /^1 more goal/,
      );
    });

    it('opens the goal menu from a row in the hidden list', async () => {
      await renderWithHiddenGoal();
      await fireEvent(screen.getByTestId('more-goal-g8'), 'longPress');
      expect(screen.getByTestId('goal-menu-rename')).toBeOnTheScreen();
    });
  });

  it('keeps drifting bubbles and selection rings clear of each other', async () => {
    const goals = Array.from({ length: 6 }, (_, i) =>
      goal(`g${i}`, `Goal number ${i}`, {
        createdAt: new Date(Date.now() - (i + 1) * DAY).toISOString(),
      }),
    );
    await localGoalStore.save(goals);
    await renderHome(305, 450);
    const boxes = goals.map((g) => {
      const style = StyleSheet.flatten(
        screen.getByTestId(`bubble-${g.id}`).parent?.props.style,
      ) as { left: number; top: number; width: number };
      const r = style.width / 2;
      return { x: style.left + r, y: style.top + r, r };
    });
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        if (!a || !b) throw new Error('missing bubble');
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
          a.r + b.r + 2 * BUBBLE_OVERHANG - 1e-6,
        );
      }
    }
  });

  it('centers two bubbles in a phone-width field', async () => {
    await localGoalStore.save([
      goal('late', 'File taxes', {
        deadline: new Date(Date.now() - DAY).toISOString(),
      }),
      goal('calm', 'Read more'),
    ]);
    await renderHome(393, 480);
    const edges = ['late', 'calm'].map((id) => {
      const style = StyleSheet.flatten(
        screen.getByTestId(`bubble-${id}`).parent?.props.style,
      ) as { left: number; width: number };
      return { left: style.left, right: style.left + style.width };
    });
    const left = Math.min(...edges.map((e) => e.left));
    const right = Math.max(...edges.map((e) => e.right));
    expect((left + right) / 2).toBeCloseTo(393 / 2, 3);
  });

  describe('motion', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    async function search(query: string) {
      await fireEvent.changeText(screen.getByTestId('search-input'), query);
    }

    async function advance(ms: number) {
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
    }

    const pair = [
      goal('cuda', 'Learn CUDA basics'),
      goal('run', 'Run a half marathon', { tint: 'teal' }),
    ];

    it('drifts and fades over time by default', async () => {
      await localGoalStore.save(pair);
      await renderHome();
      await search('cuda');
      await advance(50);
      expect(motion('run').opacity).toBeGreaterThan(0.08);
      await advance(1000);
      expect(motion('run').opacity).toBeCloseTo(0.08);
      expect(Math.abs(motion('cuda').translateY)).toBeGreaterThan(0);
    });

    it('skips drift and fades instantly with reduced motion', async () => {
      jest.mocked(useReducedMotion).mockReturnValue(true);
      await localGoalStore.save(pair);
      await renderHome();
      await search('cuda');
      // One frame, far short of the 350 ms fade.
      await advance(16);
      expect(motion('run').opacity).toBeCloseTo(0.08);
      await advance(3000);
      expect(motion('cuda').translateY).toBe(0);
      expect(motion('run').translateY).toBe(0);
    });
  });
});
