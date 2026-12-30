import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  AppState,
  Dimensions,
  Keyboard,
  Platform,
  StyleSheet,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';

import HomeScreen from '@/app/index';
import { type Goal, MAX_GOAL_LENGTH } from '@/goals/goals';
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

/** A deadline that passed this long ago and was already shown as missed. */
function late(ago: number): Partial<Goal> {
  const deadline = new Date(Date.now() - ago).toISOString();
  return { deadline, missedDeadline: deadline };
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

/** Calls every keyboard listener the screen registered for an event. */
function keyboardListeners() {
  const handlers = new Map<string, ((event: unknown) => void)[]>();
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((
    name: string,
    handler: (event: unknown) => void,
  ) => {
    handlers.set(name, [...(handlers.get(name) ?? []), handler]);
    return { remove: jest.fn() };
  }) as unknown as typeof Keyboard.addListener);
  return async (name: string, event: unknown = {}) => {
    await act(async () => {
      for (const handler of handlers.get(name) ?? []) handler(event);
    });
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

  it('gives a bubble with a caption two lines so its corners stay clear', async () => {
    const text = 'Finish the quarterly tax forms';
    await localGoalStore.save([
      goal('calm', text, { pinned: true }),
      goal('late', text, late(DAY)),
    ]);
    await renderHome(353, 480);
    for (const [id, caption] of [
      ['calm', 'Focus'],
      ['late', 'Overdue'],
    ] as const) {
      const bubble = within(screen.getByTestId(`bubble-${id}`));
      expect(bubble.getByText(caption)).toBeOnTheScreen();
      expect(bubble.getByText(text).props.numberOfLines).toBe(2);
    }
  });

  it('labels an overdue goal', async () => {
    await localGoalStore.save([goal('late', 'File taxes', late(DAY))]);
    await renderHome();
    expect(
      within(screen.getByTestId('bubble-late')).getByText('Overdue'),
    ).toBeOnTheScreen();
  });

  it('ignores presses on a faded bubble', async () => {
    await localGoalStore.save([
      goal('cuda', 'Learn CUDA basics'),
      goal('run', 'Run a half marathon', { tint: 'teal' }),
    ]);
    await renderHome();
    await fireEvent.changeText(screen.getByTestId('search-input'), 'cuda');
    await fireEvent.press(screen.getByTestId('bubble-run'));
    expect(screen.queryByTestId('details-card')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Clear search'));
    await fireEvent.press(screen.getByTestId('bubble-run'));
    // It opens once its bubble has reached the middle.
    expect(await screen.findByTestId('details-card')).toBeOnTheScreen();
  });

  it('saves the deadline picked in the new-goal form', async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId('when-chip-0'));
    await fireEvent.changeText(screen.getByTestId('create-input'), 'Ship it');
    await fireEvent.press(screen.getByTestId('create-submit'));

    const [saved] = await localGoalStore.load();
    expect(saved?.deadline).not.toBeNull();
  });

  describe('select mode', () => {
    const three = [
      goal('a', 'Alpha'),
      goal('b', 'Bravo', { pinned: true }),
      goal('c', 'Charlie'),
    ];

    it('toggles bubbles by press and hold instead of opening them', async () => {
      await localGoalStore.save(three);
      await renderHome();
      await fireEvent.press(screen.getByTestId('select-toggle'));
      expect(screen.getByText('Tap goals to select them')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('bubble-a'));
      await fireEvent(screen.getByTestId('bubble-c'), 'longPress');
      expect(screen.getByText('2 selected')).toBeOnTheScreen();
      expect(screen.queryByTestId('details-card')).toBeNull();
      expect(screen.queryByTestId('goal-menu-card')).toBeNull();
      expect(
        screen.getByTestId('bubble-a').props.accessibilityState.selected,
      ).toBe(true);
      await fireEvent.press(screen.getByTestId('bubble-a'));
      expect(screen.getByText('1 selected')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('select-toggle'));
      expect(screen.queryByTestId('selection-bar')).toBeNull();
    });

    it('focuses exactly the selected goals', async () => {
      await localGoalStore.save(three);
      await renderHome();
      await fireEvent.press(screen.getByTestId('select-toggle'));
      await fireEvent.press(screen.getByTestId('bubble-a'));
      await fireEvent.press(screen.getByTestId('bubble-c'));
      await fireEvent.press(screen.getByTestId('selection-focus'));
      expect(screen.queryByTestId('selection-bar')).toBeNull();
      const saved = await localGoalStore.load();
      expect(saved.filter((g) => g.pinned).map((g) => g.id)).toEqual([
        'a',
        'c',
      ]);
    });

    it('is not offered without goals', async () => {
      await renderHome();
      expect(screen.queryByTestId('select-toggle')).toBeNull();
    });
  });

  it('sizes bubbles by their place on the field, not by their deadline', async () => {
    await localGoalStore.save([
      goal('late', 'File taxes', late(DAY)),
      goal('calm', 'Read more'),
    ]);
    await renderHome(335, 480);
    expect(bubbleStyle('late').width).toBe(bubbleStyle('calm').width);
  });

  it('shows every goal on the field, with no hidden list', async () => {
    await localGoalStore.save(
      Array.from({ length: 20 }, (_, i) => goal(`g${i}`, `Goal number ${i}`)),
    );
    await renderHome(353, 547);
    expect(bubbleIds()).toHaveLength(20);
    expect(screen.queryByTestId('more-goals')).toBeNull();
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

    it('opens the menu on a faded bubble during a search without opening it', async () => {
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
      expect(screen.queryByTestId('details-card')).toBeNull();
    });

    it('removes a deleted goal', async () => {
      await localGoalStore.save(pair);
      await renderHome();
      await fireEvent(screen.getByTestId('bubble-cuda'), 'longPress');
      await fireEvent.press(screen.getByTestId('goal-menu-delete'));
      await fireEvent.press(screen.getByTestId('confirm-delete'));
      expect(screen.queryByTestId('bubble-cuda')).toBeNull();
      expect(screen.queryByTestId('goal-menu-rename')).toBeNull();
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
  });

  describe('selection', () => {
    const pair = [
      goal('cuda', 'Learn CUDA'),
      goal('run', 'Run a half marathon', { tint: 'teal' }),
    ];

    it('opens the details card when a bubble is tapped', async () => {
      await localGoalStore.save(pair);
      await renderHome();
      await fireEvent.press(screen.getByTestId('bubble-cuda'));
      // A bubble that is not in the middle glides there first.
      expect(await screen.findByTestId('details-card')).toBeOnTheScreen();
    });

    it('closes the menu of a deleted goal', async () => {
      await localGoalStore.save(pair);
      await renderHome();
      await fireEvent(screen.getByTestId('bubble-cuda'), 'longPress');
      expect(screen.getByTestId('goal-menu-backdrop')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('goal-menu-delete'));
      await fireEvent.press(screen.getByTestId('confirm-delete'));
      expect(screen.queryByTestId('goal-menu-backdrop')).toBeNull();
      // A new long-press opens a fresh menu for the goal pressed.
      await fireEvent(screen.getByTestId('bubble-run'), 'longPress');
      expect(screen.getByTestId('goal-menu-rename')).toBeOnTheScreen();
      expect(
        within(screen.getByTestId('goal-menu-card')).getByText(
          'Run a half marathon',
        ),
      ).toBeOnTheScreen();
    });
  });

  describe('keyboard', () => {
    it('shrinks the field above the keyboard while searching', async () => {
      const emit = keyboardListeners();
      await renderHome();
      const middle = screen.getByTestId('home-middle');
      await fireEvent.layout(middle, {
        x: 20,
        y: 139,
        width: 353,
        height: 547,
      });
      const marginBottom = () =>
        (StyleSheet.flatten(middle.props.style) as { marginBottom: number })
          .marginBottom;
      expect(marginBottom()).toBe(12);

      await fireEvent(screen.getByTestId('search-input'), 'focus');
      await emit('keyboardWillShow', {
        endCoordinates: { screenX: 0, screenY: 516, width: 393, height: 336 },
      });
      // 686 - 516 of field is under the keyboard, plus a 12 pt gap above it.
      expect(marginBottom()).toBe(12 + 170 + 12);

      await emit('keyboardWillHide');
      expect(marginBottom()).toBe(12);
    });

    it('leaves the field alone for keyboards of other inputs', async () => {
      const emit = keyboardListeners();
      await renderHome();
      const middle = screen.getByTestId('home-middle');
      await fireEvent.layout(middle, {
        x: 20,
        y: 139,
        width: 353,
        height: 547,
      });
      await emit('keyboardWillShow', {
        endCoordinates: { screenX: 0, screenY: 516, width: 393, height: 336 },
      });
      expect(
        (StyleSheet.flatten(middle.props.style) as { marginBottom: number })
          .marginBottom,
      ).toBe(12);
    });
  });

  describe('clock', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const soon = () =>
      goal('soon', 'Send the draft', {
        deadline: new Date(Date.now() + 30_000).toISOString(),
      });

    it('marks a goal overdue when its deadline passes while open', async () => {
      await localGoalStore.save([soon()]);
      await renderHome();
      const bubble = screen.getByTestId('bubble-soon');
      expect(within(bubble).queryByText('Overdue')).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(61_000);
      });
      // The bubble bursts first, then the field reshuffles.
      expect(within(bubble).queryByText('Overdue')).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(3_000);
      });
      expect(
        within(screen.getByTestId('bubble-soon')).getByText('Overdue'),
      ).toBeOnTheScreen();
    });

    it('catches up when the app comes back to the foreground', async () => {
      const listeners: ((state: string) => void)[] = [];
      jest.spyOn(AppState, 'addEventListener').mockImplementation(((
        _type: string,
        handler: (state: string) => void,
      ) => {
        listeners.push(handler);
        return { remove: jest.fn() };
      }) as unknown as typeof AppState.addEventListener);
      await localGoalStore.save([soon()]);
      await renderHome();
      // Time moves on while the app sits in the background, timers paused.
      jest.setSystemTime(Date.now() + 5 * 60_000);
      await act(async () => {
        for (const listener of listeners) listener('active');
      });
      await act(async () => {
        jest.advanceTimersByTime(3_000);
      });
      expect(
        within(screen.getByTestId('bubble-soon')).getByText('Overdue'),
      ).toBeOnTheScreen();
    });
  });

  describe('taskboard', () => {
    const today = () => {
      const day = new Date();
      day.setHours(23, 59, 59, 999);
      return day.toISOString();
    };
    const step = (id: string, text: string, order: number, due?: string) => ({
      id,
      text,
      createdAt: new Date().toISOString(),
      order,
      ...(due ? { due } : {}),
    });
    const withSteps = () => [
      goal('soon', 'Ship the site', {
        deadline: new Date(Date.now() + 2 * DAY).toISOString(),
        steps: [
          step('s1', 'Write the intro', 0, today()),
          step('s2', 'Pick a domain', 1, today()),
          step('s3', 'Tell friends', 2),
        ],
      }),
      goal('book', 'Read more', { steps: [step('b1', 'Pick a book', 0)] }),
      goal('bare', 'Learn piano', { tint: 'teal' }),
    ];

    it('turns to today from the folded corner and back from the indicator', async () => {
      await localGoalStore.save(withSteps());
      await renderHome();
      const tab = (page: string) =>
        screen.getByTestId(`page-indicator-${page}`).props.accessibilityState
          .selected;
      expect(tab('goals')).toBe(true);
      await fireEvent.press(screen.getByTestId('corner-today'));
      expect(tab('today')).toBe(true);
      await fireEvent.press(screen.getByTestId('page-indicator-goals'));
      expect(tab('goals')).toBe(true);
    });

    it('shows one big step, then today, then a step for spare time', async () => {
      await localGoalStore.save(withSteps());
      await renderHome();
      await fireEvent.press(screen.getByTestId('corner-today'));
      expect(screen.getByTestId('today-big')).toHaveTextContent(
        /Write the intro/,
      );
      expect(screen.getByTestId('today-title')).toHaveTextContent('Today (2)');
      expect(screen.getByTestId('task-s2')).toHaveTextContent(
        /Pick a domain.*Ship the site/,
      );
      expect(screen.getByText('If you have time')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('if-time-toggle'));
      expect(screen.getByTestId('task-b1')).toHaveTextContent(/Pick a book/);
      expect(screen.getByTestId('task-add-bare')).toHaveTextContent(
        /Add a first step.*Learn piano/,
      );
      // The big step is not repeated, and later steps stay on their card.
      expect(screen.queryByTestId('task-s1')).toBeNull();
      expect(screen.queryByTestId('task-s3')).toBeNull();
    });

    it('says so when nothing is planned for today', async () => {
      await localGoalStore.save(withSteps().slice(1));
      await renderHome();
      await fireEvent.press(screen.getByTestId('corner-today'));
      expect(screen.getByTestId('today-title')).toHaveTextContent(/^Today$/);
      expect(screen.getByText('Nothing planned for today')).toBeOnTheScreen();
      expect(screen.queryByTestId('today-big')).toBeNull();
      // Pressing focus brings a step into today.
      await fireEvent.press(screen.getByTestId('if-time-toggle'));
      expect(
        within(screen.getByTestId('if-time-later')).getByTestId('task-b1'),
      ).toBeOnTheScreen();
      expect(
        within(screen.getByTestId('if-time-unplanned')).getByTestId(
          'task-add-bare',
        ),
      ).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('task-focus-b1'));
      expect(screen.getByTestId('today-big')).toHaveTextContent(/Pick a book/);
      expect(screen.queryByTestId('today-free')).toBeNull();
    });

    it('makes any step the focus and clears it again', async () => {
      await localGoalStore.save(withSteps());
      await renderHome();
      await fireEvent.press(screen.getByTestId('corner-today'));
      await fireEvent.press(screen.getByTestId('if-time-toggle'));
      await fireEvent.press(screen.getByTestId('task-focus-b1'));
      expect(screen.getByTestId('today-big')).toHaveTextContent(/Pick a book/);
      // Focusing a step plans it for today.
      expect(screen.getByTestId('today-title')).toHaveTextContent('Today (3)');
      await fireEvent.press(screen.getByTestId('today-big-clear'));
      expect(screen.getByTestId('today-big')).toHaveTextContent(
        /Write the intro/,
      );
      expect(screen.getByTestId('task-b1')).toBeOnTheScreen();
    });

    it('finishes a row into history and undoes it', async () => {
      jest.mocked(useReducedMotion).mockReturnValue(true);
      await localGoalStore.save(withSteps());
      await renderHome();
      await fireEvent.press(screen.getByTestId('corner-today'));
      await fireEvent.press(screen.getByTestId('task-finish-s2'));
      expect(screen.queryByTestId('task-s2')).toBeNull();
      const saved = (await localGoalStore.load()).find((g) => g.id === 'soon');
      expect(saved?.history?.map((h) => h.text)).toEqual(['Pick a domain']);
      expect(saved?.steps?.map((s) => s.id)).toEqual(['s1', 's3']);
      await fireEvent.press(screen.getByTestId('home-undo'));
      expect(screen.getByTestId('task-s2')).toBeOnTheScreen();
      expect(screen.getByTestId('today-title')).toHaveTextContent('Today (2)');
    });

    it('brings a finished focus step back as the focus', async () => {
      jest.mocked(useReducedMotion).mockReturnValue(true);
      await localGoalStore.save(withSteps());
      await renderHome();
      await fireEvent.press(screen.getByTestId('corner-today'));
      await fireEvent.press(screen.getByTestId('task-focus-s2'));
      await fireEvent.press(screen.getByTestId('today-big-done'));
      expect(screen.getByTestId('today-big')).toHaveTextContent(
        /Write the intro/,
      );
      await fireEvent.press(screen.getByTestId('home-undo'));
      expect(screen.getByTestId('today-big')).toHaveTextContent(
        /Pick a domain/,
      );
      expect(screen.getByTestId('today-big-clear')).toBeOnTheScreen();
    });

    it('opens the goal card from a row', async () => {
      await localGoalStore.save(withSteps());
      await renderHome();
      await fireEvent.press(screen.getByTestId('corner-today'));
      await fireEvent.press(screen.getByTestId('if-time-toggle'));
      await fireEvent.press(screen.getByTestId('task-add-bare'));
      expect(screen.getByTestId('details-card')).toBeOnTheScreen();
    });

    const expanded = (id: string) =>
      screen.getByTestId(id).props.accessibilityState.expanded;

    it('keeps steps for spare time folded until asked for', async () => {
      await localGoalStore.save(withSteps());
      await renderHome();
      await fireEvent.press(screen.getByTestId('corner-today'));
      const toggle = screen.getByTestId('if-time-toggle');
      expect(toggle).toHaveTextContent(/If you have time.*2/);
      expect(expanded('if-time-toggle')).toBe(false);
      expect(screen.queryByTestId('task-b1')).toBeNull();
      expect(screen.queryByTestId('task-add-bare')).toBeNull();
      await fireEvent.press(toggle);
      expect(expanded('if-time-toggle')).toBe(true);
      expect(screen.getByTestId('task-b1')).toBeOnTheScreen();
      expect(screen.getByTestId('task-add-bare')).toBeOnTheScreen();
      await fireEvent.press(toggle);
      expect(screen.queryByTestId('task-b1')).toBeNull();
    });

    it('lists spare time before the goals done', async () => {
      await localGoalStore.save([
        ...withSteps(),
        goal('old', 'Fix the bike', { doneAt: new Date().toISOString() }),
      ]);
      await renderHome();
      await fireEvent.press(screen.getByTestId('corner-today'));
      expect(expanded('done-goals-toggle')).toBe(false);
      expect(screen.getByTestId('done-goals-toggle')).toHaveTextContent(
        /Goals done.*\(1\)/,
      );
      expect(
        screen
          .getAllByTestId(/^(if-time|done-goals)-toggle$/)
          .map((node) => node.props.testID),
      ).toEqual(['if-time-toggle', 'done-goals-toggle']);
      await fireEvent.press(screen.getByTestId('done-goals-toggle'));
      expect(screen.getByTestId('done-goal-old')).toBeOnTheScreen();
      expect(screen.queryByTestId('task-b1')).toBeNull();
    });

    it('has no button to hide Today on a phone', async () => {
      await localGoalStore.save(withSteps());
      await renderHome();
      expect(screen.queryByTestId('today-collapse')).toBeNull();
      expect(screen.queryByTestId('today-expand')).toBeNull();
    });

    describe('beside the field on a wide window', () => {
      const PANEL_KEY = 'juggle.today-panel.v1';
      const before = {
        window: Dimensions.get('window'),
        screen: Dimensions.get('screen'),
      };
      const panelHidden = () =>
        StyleSheet.flatten(
          screen.getByTestId('taskboard-panel', { includeHiddenElements: true })
            .props.style,
        ).opacity === 0;

      beforeEach(() => {
        const size = { width: 1280, height: 800, scale: 1, fontScale: 1 };
        Dimensions.set({ window: size, screen: size });
      });

      afterEach(async () => {
        await act(async () => Dimensions.set(before));
      });

      it('hides Today, remembers it, and brings it back', async () => {
        await localGoalStore.save(withSteps());
        await renderHome();
        expect(panelHidden()).toBe(false);
        expect(screen.queryByTestId('today-expand')).toBeNull();
        await fireEvent.press(screen.getByTestId('if-time-toggle'));

        await fireEvent.press(screen.getByTestId('today-collapse'));
        // Out of reach at once, and gone when it has slid out.
        expect(screen.queryByTestId('taskboard-panel')).toBeNull();
        await waitFor(() => expect(panelHidden()).toBe(true));
        expect(screen.getByTestId('today-expand')).toBeOnTheScreen();
        expect(screen.getByTestId('today-show')).toHaveTextContent('Today (2)');
        expect(await AsyncStorage.getItem(PANEL_KEY)).toBe('closed');

        await fireEvent.press(screen.getByTestId('today-expand'));
        expect(panelHidden()).toBe(false);
        expect(screen.queryByTestId('today-expand')).toBeNull();
        expect(await AsyncStorage.getItem(PANEL_KEY)).toBe('open');
        // The section opened before is still open.
        expect(screen.getByTestId('task-b1')).toBeOnTheScreen();
      });

      it('starts hidden when it was left hidden', async () => {
        await AsyncStorage.setItem(PANEL_KEY, 'closed');
        await localGoalStore.save(withSteps());
        await renderHome();
        expect(panelHidden()).toBe(true);
        expect(screen.getByTestId('today-expand')).toBeOnTheScreen();
      });

      it('shows Today when the saved choice makes no sense', async () => {
        await AsyncStorage.setItem(PANEL_KEY, '{"open":');
        await localGoalStore.save(withSteps());
        await renderHome();
        expect(panelHidden()).toBe(false);
      });
    });
  });

  describe('focus', () => {
    it('focuses a goal from its menu and unfocuses it again', async () => {
      await localGoalStore.save([
        goal('late', 'File taxes', late(DAY)),
        goal('calm', 'Read more'),
      ]);
      await renderHome();
      await fireEvent(screen.getByTestId('bubble-calm'), 'longPress');
      await fireEvent.press(screen.getByTestId('goal-menu-focus'));
      expect(
        within(screen.getByTestId('bubble-calm')).getByText('Focus'),
      ).toBeOnTheScreen();
      expect(
        (await localGoalStore.load()).find((g) => g.id === 'calm')?.pinned,
      ).toBe(true);
      // The focused goal leads the taskboard.
      await fireEvent.press(screen.getByTestId('corner-today'));
      await fireEvent.press(screen.getByTestId('if-time-toggle'));
      const rows = screen.getAllByTestId(/^task-add-(late|calm)$/);
      expect(rows[0]?.props.testID).toBe('task-add-calm');
      await fireEvent.press(screen.getByTestId('page-indicator-goals'));

      await fireEvent(screen.getByTestId('bubble-calm'), 'longPress');
      expect(screen.getByTestId('goal-menu-focus')).toHaveTextContent(
        'Unfocus',
      );
      await fireEvent.press(screen.getByTestId('goal-menu-focus'));
      expect(
        within(screen.getByTestId('bubble-calm')).queryByText('Focus'),
      ).toBeNull();
    });
  });

  describe('missed deadline', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const missedGoal = () =>
      goal('late', 'File taxes', {
        deadline: new Date(Date.now() - DAY).toISOString(),
        history: [
          { id: 'h', text: 'Gathered forms', doneAt: new Date().toISOString() },
        ],
      });

    it('bursts, then shows a calm notice once and keeps progress', async () => {
      await localGoalStore.save([missedGoal(), goal('calm', 'Read more')]);
      await renderHome();
      expect(screen.queryByTestId('missed-card')).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(3_000);
      });
      expect(screen.getByTestId('missed-card')).toHaveTextContent(
        /This deadline passed\. The goal is still yours\./,
      );
      const [saved] = await localGoalStore.load();
      expect(saved?.missedDeadline).toBe(saved?.deadline);
      expect(saved?.history).toHaveLength(1);

      await fireEvent.press(screen.getByTestId('missed-not-now'));
      expect(screen.queryByTestId('missed-card')).toBeNull();
    });

    it('opens the deadline editor from the notice', async () => {
      await localGoalStore.save([missedGoal()]);
      await renderHome();
      await act(async () => {
        jest.advanceTimersByTime(3_000);
      });
      await fireEvent.press(screen.getByTestId('missed-new-deadline'));
      expect(screen.getByTestId('details-card')).toBeOnTheScreen();
      expect(screen.queryByTestId('missed-card')).toBeNull();
    });

    it('does not show again for a deadline already shown', async () => {
      const shown = missedGoal();
      await localGoalStore.save([
        { ...shown, missedDeadline: shown.deadline ?? undefined },
      ]);
      await renderHome();
      await act(async () => {
        jest.advanceTimersByTime(3_000);
      });
      expect(screen.queryByTestId('missed-card')).toBeNull();
    });
  });
});
