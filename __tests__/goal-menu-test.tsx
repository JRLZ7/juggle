import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, StyleSheet } from 'react-native';

import { GoalMenu, menuTriggerProps } from '@/components/goal-menu';
import type { Goal } from '@/goals/goals';

const goal: Goal = {
  id: 'g1',
  text: 'Learn CUDA',
  createdAt: new Date().toISOString(),
  deadline: null,
  tint: 'purple',
};

async function renderMenu() {
  const onRename = jest.fn();
  const onDelete = jest.fn();
  const onClose = jest.fn();
  await render(
    <GoalMenu
      goal={goal}
      onRename={onRename}
      onDelete={onDelete}
      onClose={onClose}
    />,
  );
  return { onRename, onDelete, onClose };
}

describe('GoalMenu', () => {
  it('renders nothing without a goal', async () => {
    await render(
      <GoalMenu
        goal={null}
        onRename={jest.fn()}
        onDelete={jest.fn()}
        onClose={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('goal-menu-rename')).toBeNull();
  });

  it('keeps the rename card above the iPhone keyboard', async () => {
    const handlers = new Map<string, ((event: unknown) => unknown)[]>();
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((
      name: string,
      handler: (event: unknown) => unknown,
    ) => {
      handlers.set(name, [...(handlers.get(name) ?? []), handler]);
      return { remove: jest.fn() };
    }) as unknown as typeof Keyboard.addListener);
    await renderMenu();
    await fireEvent.press(screen.getByTestId('goal-menu-rename'));
    expect(screen.getByTestId('rename-input').props.autoFocus).toBe(true);
    // A 667 pt iPhone with its 216 pt keyboard up.
    const overlay = screen.getByTestId('goal-menu-overlay');
    await fireEvent.layout(overlay, { x: 0, y: 0, width: 375, height: 667 });
    await act(async () => {
      for (const handler of handlers.get('keyboardWillShow') ?? []) {
        await handler({
          endCoordinates: { screenX: 0, screenY: 451, width: 375, height: 216 },
        });
      }
    });
    const style = StyleSheet.flatten(
      screen.getByTestId('goal-menu-overlay').props.style,
    ) as { paddingBottom?: number };
    expect(style.paddingBottom).toBe(216);
  });

  it('shows the goal text with rename and delete actions', async () => {
    await renderMenu();
    expect(screen.getByText('Learn CUDA')).toBeOnTheScreen();
    expect(screen.getByTestId('goal-menu-rename')).toBeOnTheScreen();
    expect(screen.getByTestId('goal-menu-delete')).toBeOnTheScreen();
  });

  it('renames with the typed text', async () => {
    const { onRename, onClose } = await renderMenu();
    await fireEvent.press(screen.getByTestId('goal-menu-rename'));
    expect(screen.getByTestId('rename-input').props.value).toBe('Learn CUDA');
    await fireEvent.changeText(
      screen.getByTestId('rename-input'),
      'Learn CUDA deeply',
    );
    await fireEvent.press(screen.getByTestId('rename-save'));
    expect(onRename).toHaveBeenCalledWith('g1', 'Learn CUDA deeply');
    expect(onClose).toHaveBeenCalled();
  });

  it('asks for text when renaming to blank', async () => {
    const { onRename, onClose } = await renderMenu();
    await fireEvent.press(screen.getByTestId('goal-menu-rename'));
    await fireEvent.changeText(screen.getByTestId('rename-input'), '   ');
    await fireEvent.press(screen.getByTestId('rename-save'));
    expect(screen.getByText('Type a goal first')).toBeOnTheScreen();
    expect(onRename).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('deletes only after confirming', async () => {
    const { onDelete } = await renderMenu();
    await fireEvent.press(screen.getByTestId('goal-menu-delete'));
    expect(screen.getByText('Delete this goal?')).toBeOnTheScreen();
    expect(onDelete).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('confirm-delete'));
    expect(onDelete).toHaveBeenCalledWith('g1');
  });

  it('cancels a delete without calling anything but close', async () => {
    const { onDelete, onRename, onClose } = await renderMenu();
    await fireEvent.press(screen.getByTestId('goal-menu-delete'));
    await fireEvent.press(screen.getByText('Cancel'));
    expect(onDelete).not.toHaveBeenCalled();
    expect(onRename).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('closes from Cancel, the last option, without changing anything', async () => {
    const { onDelete, onRename, onClose } = await renderMenu();
    await fireEvent.press(screen.getByTestId('goal-menu-cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
    expect(onRename).not.toHaveBeenCalled();
  });

  it('closes when the backdrop is pressed', async () => {
    const { onClose } = await renderMenu();
    await fireEvent.press(screen.getByTestId('goal-menu-backdrop'));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('menuTriggerProps', () => {
  it('opens on a 450ms long-press and on right-click without the browser menu', () => {
    const open = jest.fn();
    const props = menuTriggerProps(open) as {
      delayLongPress: number;
      onLongPress(): void;
      onContextMenu(event: { preventDefault(): void }): void;
    };
    expect(props.delayLongPress).toBe(450);
    props.onLongPress();
    expect(open).toHaveBeenCalledTimes(1);
    const preventDefault = jest.fn();
    props.onContextMenu({ preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(2);
  });
});
