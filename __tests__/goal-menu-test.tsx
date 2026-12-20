import { fireEvent, render, screen } from '@testing-library/react-native';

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
