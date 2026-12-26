import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import { getAnimatedStyle, useReducedMotion } from 'react-native-reanimated';

import { CreateSheet as Sheet } from '@/components/create-sheet';
import { NO_DEADLINE } from '@/goals/goals';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  // Jest 30's restoreMocks leaves plain jest.fn() mocks alone, so each test
  // sets this in beforeEach.
  return { ...actual, __esModule: true, useReducedMotion: jest.fn() };
});

/** The sheet inside a gesture root, as the app layout provides. */
function CreateSheet(props: Parameters<typeof Sheet>[0]) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Sheet {...props} />
    </GestureHandlerRootView>
  );
}

/** Lets springs, timings and their completion callbacks run out. */
async function finishAnimations() {
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
}

/** Gives the open card a size, as onLayout would on a phone. */
async function layoutCard() {
  await fireEvent.layout(screen.getByTestId('sheet-card'), {
    x: 20,
    y: 560,
    width: 350,
    height: 200,
  });
  await finishAnimations();
}

async function submit(text: string) {
  await fireEvent.changeText(screen.getByTestId('create-input'), text);
  await fireEvent.press(screen.getByTestId('create-submit'));
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(useReducedMotion).mockReturnValue(false);
});

afterEach(() => {
  jest.useRealTimers();
});

test('collapsed sheet shows only the handle', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState={false} />);

  const handle = screen.getByTestId('sheet-handle');
  expect(handle.props.accessibilityRole).toBe('button');
  expect(handle.props.accessibilityHint).toBe(
    'Swipe up or double tap to add a goal',
  );
  expect(screen.getByText('New goal')).toBeTruthy();
  expect(screen.queryByTestId('create-input')).toBeNull();
});

test('pressing the handle reveals the form', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState={false} />);

  await fireEvent.press(screen.getByTestId('sheet-handle'));

  expect(screen.getByTestId('create-input')).toBeTruthy();
});

test('swiping the handle up past the threshold opens the sheet', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState={false} />);

  await act(async () => {
    fireGestureHandler(getByGestureTestId('sheet-handle-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: -40, velocityY: -100 },
      { translationY: -120, velocityY: -100 },
    ]);
  });
  await finishAnimations();

  expect(screen.getByTestId('create-input')).toBeTruthy();
});

test('a fast short flick up opens the sheet', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState={false} />);

  await act(async () => {
    fireGestureHandler(getByGestureTestId('sheet-handle-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: -20, velocityY: -800 },
    ]);
  });
  await finishAnimations();

  expect(screen.getByTestId('create-input')).toBeTruthy();
});

test('a short slow swipe up leaves the sheet closed', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState={false} />);

  await act(async () => {
    fireGestureHandler(getByGestureTestId('sheet-handle-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: -12, velocityY: -50 },
    ]);
  });
  await finishAnimations();

  expect(screen.queryByTestId('create-input')).toBeNull();
});

test('submitting runs onCreate after the fly-up and collapses the sheet', async () => {
  const onCreate = jest.fn();
  await render(<CreateSheet onCreate={onCreate} emptyState={false} />);
  await fireEvent.press(screen.getByTestId('sheet-handle'));
  await layoutCard();

  await submit('Ship Juggle v1');
  // The new goal waits for the card to finish flying up into the field.
  expect(onCreate).not.toHaveBeenCalled();
  expect(screen.getByTestId('sheet-ghost')).toBeTruthy();
  await finishAnimations();

  expect(onCreate).toHaveBeenCalledTimes(1);
  expect(onCreate).toHaveBeenCalledWith('Ship Juggle v1', NO_DEADLINE);
  expect(screen.queryByTestId('create-input')).toBeNull();
  expect(screen.getByTestId('sheet-handle')).toBeTruthy();
});

test('the card flies into the spot the new bubble will take', async () => {
  const onCreate = jest.fn();
  const flyTarget = jest.fn(() => ({ x: 100, y: 200, diameter: 84 }));
  await render(
    <CreateSheet
      onCreate={onCreate}
      emptyState={false}
      flyTarget={flyTarget}
    />,
  );
  await fireEvent.press(screen.getByTestId('sheet-handle'));
  await layoutCard();

  await submit('Ship Juggle v1');
  expect(flyTarget).toHaveBeenCalledWith('Ship Juggle v1', NO_DEADLINE);
  // Just before the end of the 450 ms fly-up.
  await act(async () => {
    jest.advanceTimersByTime(440);
  });
  const readStyle = getAnimatedStyle as unknown as (node: unknown) => unknown;
  const ghost = readStyle(screen.getByTestId('sheet-ghost')) as {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  expect(ghost.left).toBeCloseTo(100 - 42, 0);
  expect(ghost.top).toBeCloseTo(200 - 42, 0);
  expect(ghost.width).toBeCloseTo(84, 0);
  expect(ghost.height).toBeCloseTo(84, 0);
  await finishAnimations();
  expect(onCreate).toHaveBeenCalledTimes(1);
});

test('with reduced motion onCreate runs at once', async () => {
  jest.mocked(useReducedMotion).mockReturnValue(true);
  const onCreate = jest.fn();
  await render(<CreateSheet onCreate={onCreate} emptyState={false} />);
  await fireEvent.press(screen.getByTestId('sheet-handle'));
  await layoutCard();

  await submit('Ship Juggle v1');

  expect(onCreate).toHaveBeenCalledWith('Ship Juggle v1', NO_DEADLINE);
  expect(screen.queryByTestId('sheet-ghost')).toBeNull();
  await finishAnimations();
  expect(screen.queryByTestId('create-input')).toBeNull();
});

test('blank submit shows an error and does not create', async () => {
  const onCreate = jest.fn();
  await render(<CreateSheet onCreate={onCreate} emptyState={false} />);
  await fireEvent.press(screen.getByTestId('sheet-handle'));

  await fireEvent.press(screen.getByTestId('create-submit'));
  await finishAnimations();

  expect(screen.getByTestId('create-error')).toHaveTextContent(
    'Type a goal first',
  );
  expect(onCreate).not.toHaveBeenCalled();
});

test('tapping outside closes the sheet', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState={false} />);
  await fireEvent.press(screen.getByTestId('sheet-handle'));

  await fireEvent.press(screen.getByTestId('sheet-backdrop'));
  await finishAnimations();

  expect(screen.queryByTestId('create-input')).toBeNull();
});

test('swiping the card down closes the sheet', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState={false} />);
  await fireEvent.press(screen.getByTestId('sheet-handle'));
  await finishAnimations();

  await act(async () => {
    fireGestureHandler(getByGestureTestId('sheet-card-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: 60, velocityY: 900 },
    ]);
  });
  await finishAnimations();

  expect(screen.queryByTestId('create-input')).toBeNull();
});

test('a slow swipe down past a quarter of the card closes the sheet', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState={false} />);
  await fireEvent.press(screen.getByTestId('sheet-handle'));
  await layoutCard();

  await act(async () => {
    fireGestureHandler(getByGestureTestId('sheet-card-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: 80, velocityY: 50 },
    ]);
  });
  await finishAnimations();

  expect(screen.queryByTestId('create-input')).toBeNull();
});

test('a short slow swipe down leaves the sheet open', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState={false} />);
  await fireEvent.press(screen.getByTestId('sheet-handle'));
  await layoutCard();

  await act(async () => {
    fireGestureHandler(getByGestureTestId('sheet-card-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: 30, velocityY: 50 },
    ]);
  });
  await finishAnimations();

  expect(screen.getByTestId('create-input')).toBeTruthy();
});

test('a second submit during the fly-up never loses the first goal', async () => {
  const onCreate = jest.fn();
  await render(<CreateSheet onCreate={onCreate} emptyState={false} />);
  await fireEvent.press(screen.getByTestId('sheet-handle'));
  await layoutCard();

  await submit('Ship Juggle v1');
  expect(screen.getByTestId('sheet-ghost')).toBeTruthy();
  // Typing and pressing return again while the card is still flying.
  const input = screen.getByTestId('create-input');
  await fireEvent(input, 'changeText', 'Second goal');
  await fireEvent(input, 'submitEditing');
  await finishAnimations();

  expect(onCreate).toHaveBeenCalledTimes(1);
  expect(onCreate).toHaveBeenCalledWith('Ship Juggle v1', NO_DEADLINE);
});

test('empty state starts open with the heading', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState />);

  expect(screen.getByTestId('create-input')).toBeTruthy();
  expect(screen.getByText('What do you want to pursue?')).toBeTruthy();
  // One title: the heading replaces the small form label.
  expect(
    within(screen.getByTestId('sheet-card')).queryByText('New goal'),
  ).toBeNull();
});

describe('the deadline field', () => {
  async function openSheet(onCreate = jest.fn()) {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await render(<CreateSheet onCreate={onCreate} emptyState={false} />);
    await fireEvent.press(screen.getByTestId('sheet-handle'));
    await layoutCard();
    return onCreate;
  }
  const typeWhen = (text: string) =>
    fireEvent(screen.getByTestId('create-when'), 'changeText', text);
  const returnInWhen = () =>
    fireEvent(screen.getByTestId('create-when'), 'submitEditing');

  test('Return in the deadline adds the goal with it', async () => {
    const onCreate = await openSheet();
    await fireEvent(
      screen.getByTestId('create-input'),
      'changeText',
      'Ship Juggle v1',
    );
    await typeWhen('2-3 weeks');
    expect(screen.getByLabelText(/^Use deadline/)).toBeTruthy();
    await returnInWhen();
    expect(onCreate).toHaveBeenCalledWith('Ship Juggle v1', {
      deadline: expect.any(String),
      deadlineEarliest: expect.any(String),
    });
  });

  test('Return in the deadline without a name keeps it and adds nothing', async () => {
    const onCreate = await openSheet();
    await typeWhen('2-3 weeks');
    await returnInWhen();
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^Deadline .*, clear$/)).toBeTruthy();
  });

  test('a guess nobody accepted still counts', async () => {
    const onCreate = await openSheet();
    await typeWhen('mar 3');
    await submit('Ship Juggle v1');
    expect(onCreate).toHaveBeenCalledWith('Ship Juggle v1', {
      deadline: expect.any(String),
    });
  });

  test('a deadline it cannot read asks again instead of guessing', async () => {
    const onCreate = await openSheet();
    await typeWhen('whenever');
    await submit('Ship Juggle v1');
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getByTestId('create-error')).toHaveTextContent(
      'Try a date like Mar 3, or 2 weeks',
    );
    await typeWhen('');
    expect(screen.queryByTestId('create-error')).toBeNull();
  });

  test('an example fills the field, and the pill clears it', async () => {
    await openSheet();
    await fireEvent.press(screen.getByTestId('when-chip-1'));
    expect(screen.getByTestId('create-when').props.value).toBe('2-3 weeks');
    await fireEvent.press(screen.getByTestId('when-guess'));
    expect(screen.getByTestId('create-when').props.value).toBe('');
    expect(screen.getByTestId('when-chip-0')).toBeTruthy();
  });
});
