import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import { useReducedMotion } from 'react-native-reanimated';

import { CreateSheet as Sheet } from '@/components/create-sheet';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  // Reset by restoreMocks to return undefined, which reads as motion allowed.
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

async function submit(text: string) {
  await fireEvent.changeText(screen.getByTestId('create-input'), text);
  await fireEvent.press(screen.getByTestId('create-submit'));
}

beforeEach(() => {
  jest.useFakeTimers();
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
  await fireEvent.layout(screen.getByTestId('sheet-card'), {
    x: 20,
    y: 560,
    width: 350,
    height: 200,
  });
  await finishAnimations();

  await submit('Ship Juggle v1');
  // The new goal waits for the card to finish flying up into the field.
  expect(onCreate).not.toHaveBeenCalled();
  await finishAnimations();

  expect(onCreate).toHaveBeenCalledTimes(1);
  expect(onCreate).toHaveBeenCalledWith('Ship Juggle v1', 'none');
  expect(screen.queryByTestId('create-input')).toBeNull();
  expect(screen.getByTestId('sheet-handle')).toBeTruthy();
});

test('with reduced motion onCreate runs at once', async () => {
  jest.mocked(useReducedMotion).mockReturnValue(true);
  const onCreate = jest.fn();
  await render(<CreateSheet onCreate={onCreate} emptyState={false} />);
  await fireEvent.press(screen.getByTestId('sheet-handle'));

  await submit('Ship Juggle v1');

  expect(onCreate).toHaveBeenCalledWith('Ship Juggle v1', 'none');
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

test('empty state starts open with the heading', async () => {
  await render(<CreateSheet onCreate={jest.fn()} emptyState />);

  expect(screen.getByTestId('create-input')).toBeTruthy();
  expect(screen.getByText('What do you want to pursue?')).toBeTruthy();
});
