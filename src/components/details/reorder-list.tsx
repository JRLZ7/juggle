import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Milestone, Step } from '@/goals/goals';
import { DURATION, GLIDE } from '@/theme/motion';
import type { Theme } from '@/theme/tokens';

import type { LayoutGroup, StepGroup } from './model';
import { DetailInput } from './parts';

const ROW = 52;
const HOLD_MS = 250;

/** One line of the list: a milestone heading or a step. */
interface Row {
  key: string;
  kind: 'header' | 'step';
  /** The milestone block the row belongs to; -1 for ungrouped rows. */
  block: number;
  step?: Step;
  milestone?: Milestone;
}

/** A milestone heading and its steps, as rows start..start+len. */
interface Block {
  start: number;
  len: number;
}

function buildRows(groups: readonly StepGroup[]): {
  rows: Row[];
  blocks: Block[];
} {
  const rows: Row[] = [];
  const blocks: Block[] = [];
  // The ungrouped heading is a place to drop steps, so it only shows when
  // there are steps and milestones to move them between.
  const looseHeading =
    groups.some((g) => g.milestone !== null) &&
    groups.some((g) => g.steps.length > 0);
  for (const group of groups) {
    const { milestone } = group;
    if (!milestone) {
      if (looseHeading) {
        rows.push({ key: 'loose', kind: 'header', block: -1 });
      }
      for (const step of group.steps) {
        rows.push({ key: step.id, kind: 'step', block: -1, step });
      }
      continue;
    }
    const block = blocks.length;
    const start = rows.length;
    rows.push({ key: milestone.id, kind: 'header', block, milestone });
    for (const step of group.steps) {
      rows.push({ key: step.id, kind: 'step', block, step });
    }
    blocks.push({ start, len: rows.length - start });
  }
  return { rows, blocks };
}

/** Milestones and steps in the order of a list of rows. */
function layoutOf(rows: readonly Row[]): LayoutGroup[] {
  const layout: LayoutGroup[] = [{ milestoneId: null, stepIds: [] }];
  for (const row of rows) {
    if (row.kind === 'header' && row.milestone) {
      layout.push({ milestoneId: row.milestone.id, stepIds: [] });
    } else if (row.step) {
      layout[layout.length - 1]?.stepIds.push(row.step.id);
    }
  }
  return layout;
}

/**
 * Steps and milestones in edit mode. Hold a step (or grab its handle) and
 * drag it anywhere, into another milestone too. Hold a milestone heading to
 * move it with its steps. Rows have one fixed height so drop slots are
 * simple to work out.
 */
export function ReorderList({
  groups,
  theme,
  tintText,
  onDragging,
  onArrange,
  onDeleteStep,
  onRenameMilestone,
  onDeleteMilestone,
}: {
  groups: StepGroup[];
  theme: Theme;
  tintText: string;
  onDragging(dragging: boolean): void;
  onArrange(layout: LayoutGroup[]): void;
  onDeleteStep(step: Step): void;
  onRenameMilestone(id: string, title: string): void;
  onDeleteMilestone(milestone: Milestone): void;
}) {
  const { rows, blocks } = buildRows(groups);
  const firstStepSlot = rows[0]?.key === 'loose' ? 1 : 0;
  const active = useSharedValue(-1);
  const activeBlock = useSharedValue(-1);
  const target = useSharedValue(-1);
  const offset = useSharedValue(0);

  const reset = () => {
    onDragging(false);
    // Rows render in their new order now; let them sit there unshifted.
    active.value = -1;
    activeBlock.value = -1;
    target.value = -1;
    offset.value = 0;
  };
  const dropStep = (from: number, to: number) => {
    if (from !== to) {
      const next = [...rows];
      const [moved] = next.splice(from, 1);
      if (moved) next.splice(to, 0, moved);
      onArrange(layoutOf(next));
    }
    reset();
  };
  const dropBlock = (from: number, to: number) => {
    if (from !== to) {
      const order = blocks.map((_, i) => i);
      order.splice(from, 1);
      order.splice(to, 0, from);
      const next = rows.filter((r) => r.block < 0);
      for (const index of order) {
        const block = blocks[index];
        if (block)
          next.push(...rows.slice(block.start, block.start + block.len));
      }
      onArrange(layoutOf(next));
    }
    reset();
  };

  return (
    <View testID="reorder-list" style={{ height: rows.length * ROW }}>
      {rows.map((row, index) => (
        <ReorderRow
          key={row.key}
          row={row}
          index={index}
          count={rows.length}
          firstStepSlot={firstStepSlot}
          blocks={blocks}
          theme={theme}
          tintText={tintText}
          active={active}
          activeBlock={activeBlock}
          target={target}
          offset={offset}
          onStart={() => onDragging(true)}
          onDropStep={dropStep}
          onDropBlock={dropBlock}
          onDeleteStep={onDeleteStep}
          onRenameMilestone={onRenameMilestone}
          onDeleteMilestone={onDeleteMilestone}
        />
      ))}
    </View>
  );
}

function ReorderRow({
  row,
  index,
  count,
  firstStepSlot,
  blocks,
  theme,
  tintText,
  active,
  activeBlock,
  target,
  offset,
  onStart,
  onDropStep,
  onDropBlock,
  onDeleteStep,
  onRenameMilestone,
  onDeleteMilestone,
}: {
  row: Row;
  index: number;
  count: number;
  firstStepSlot: number;
  blocks: Block[];
  theme: Theme;
  tintText: string;
  active: SharedValue<number>;
  activeBlock: SharedValue<number>;
  target: SharedValue<number>;
  offset: SharedValue<number>;
  onStart(): void;
  onDropStep(from: number, to: number): void;
  onDropBlock(from: number, to: number): void;
  onDeleteStep(step: Step): void;
  onRenameMilestone(id: string, title: string): void;
  onDeleteMilestone(milestone: Milestone): void;
}) {
  const { block } = row;
  const isStep = row.kind === 'step';
  const movable = isStep || block >= 0;
  const [renaming, setRenaming] = useState(false);

  const onActivate = () => {
    'worklet';
    active.value = index;
    activeBlock.value = isStep ? -1 : block;
    target.value = isStep ? index : block;
    offset.value = 0;
    scheduleOnRN(onStart);
  };
  const onUpdate = (event: { translationY: number }) => {
    'worklet';
    offset.value = event.translationY;
    if (isStep) {
      target.value = Math.max(
        firstStepSlot,
        Math.min(count - 1, Math.round(index + event.translationY / ROW)),
      );
      return;
    }
    // A milestone lands past every other milestone whose middle its
    // heading has crossed.
    const heading = index * ROW + event.translationY + ROW / 2;
    let slot = 0;
    for (let j = 0; j < blocks.length; j++) {
      const other = blocks[j];
      if (j === block || !other) continue;
      if ((other.start + other.len / 2) * ROW < heading) slot++;
    }
    target.value = slot;
  };
  const onDeactivate = () => {
    'worklet';
    if (isStep) scheduleOnRN(onDropStep, index, target.value);
    else scheduleOnRN(onDropBlock, block, target.value);
  };
  // Hold anywhere on the row, or drag the handle straight away.
  const hold = usePanGesture({
    enabled: movable && !renaming,
    activateAfterLongPress: HOLD_MS,
    onActivate,
    onUpdate,
    onDeactivate,
  });
  const handle = usePanGesture({
    enabled: movable,
    minDistance: 2,
    onActivate,
    onUpdate,
    onDeactivate,
  });

  // Other rows slide out of the way; set once per change so each slide
  // runs to the end instead of restarting every frame.
  const shift = useSharedValue(0);
  const blockLens = blocks.map((b) => b.len);
  useAnimatedReaction(
    () => {
      const a = active.value;
      const t = target.value;
      if (a < 0) return 0;
      const moving = activeBlock.value;
      if (moving >= 0) {
        if (block < 0 || block === moving) return 0;
        const size = (blockLens[moving] ?? 0) * ROW;
        if (moving < t && block > moving && block <= t) return -size;
        if (t < moving && block >= t && block < moving) return size;
        return 0;
      }
      if (a === index) return 0;
      if (a < index && index <= t) return -ROW;
      if (t <= index && index < a) return ROW;
      return 0;
    },
    (next, previous) => {
      if (next === previous) return;
      shift.value =
        active.value >= 0
          ? withTiming(next, { duration: DURATION.short, easing: GLIDE })
          : next;
    },
    [index, block, blockLens.join(',')],
  );

  const style = useAnimatedStyle(() => {
    const lifted =
      active.value === index ||
      (activeBlock.value >= 0 && activeBlock.value === block);
    if (lifted) {
      return {
        zIndex: 10,
        borderRadius: 10,
        transform: [{ translateY: offset.value }, { scale: 1.02 }],
        boxShadow: '0 6px 18px rgba(0, 0, 0, 0.16)',
      };
    }
    return {
      zIndex: 0,
      borderRadius: 0,
      transform: [{ translateY: shift.value }, { scale: 1 }],
      boxShadow: '0 0 0 rgba(0, 0, 0, 0)',
    };
  }, [index, block]);

  const handleView = movable ? (
    <GestureDetector gesture={handle}>
      <View
        testID={isStep ? 'reorder-handle' : 'milestone-handle'}
        accessibilityLabel={`Move ${isStep ? row.step?.text : row.milestone?.title}`}
        style={styles.handle}
      >
        <Feather name="menu" size={18} color={theme.textMuted} />
      </View>
    </GestureDetector>
  ) : null;

  let body: React.ReactNode;
  if (row.step) {
    const { step } = row;
    body = (
      <>
        <Pressable
          testID="reorder-delete"
          accessibilityRole="button"
          accessibilityLabel={`Delete ${step.text}`}
          onPress={() => onDeleteStep(step)}
          hitSlop={8}
        >
          <Feather name="minus-circle" size={20} color={theme.danger} />
        </Pressable>
        <Text
          numberOfLines={1}
          style={[styles.text, { color: theme.textPrimary }]}
        >
          {step.text}
        </Text>
        {handleView}
      </>
    );
  } else if (row.milestone) {
    const { milestone } = row;
    body = (
      <>
        <Pressable
          testID="milestone-delete"
          accessibilityRole="button"
          accessibilityLabel={`Delete milestone ${milestone.title}`}
          onPress={() => onDeleteMilestone(milestone)}
          hitSlop={8}
        >
          <Feather name="minus-circle" size={20} color={theme.danger} />
        </Pressable>
        {renaming ? (
          <RenameInput
            title={milestone.title}
            theme={theme}
            onDone={(title) => {
              setRenaming(false);
              if (title && title !== milestone.title) {
                onRenameMilestone(milestone.id, title);
              }
            }}
          />
        ) : (
          <Pressable
            testID="milestone-title"
            accessibilityRole="button"
            accessibilityLabel={`Rename ${milestone.title}`}
            onPress={() => setRenaming(true)}
            style={styles.titleWrap}
          >
            <Feather name="flag" size={13} color={tintText} />
            <Text
              numberOfLines={1}
              style={[styles.heading, { color: theme.textPrimary }]}
            >
              {milestone.title}
            </Text>
            <Feather name="edit-2" size={12} color={theme.textMuted} />
          </Pressable>
        )}
        {handleView}
      </>
    );
  } else {
    body = (
      <Text style={[styles.looseHeading, { color: theme.textMuted }]}>
        No milestone
      </Text>
    );
  }

  return (
    <GestureDetector gesture={hold}>
      <Animated.View
        testID={isStep ? 'reorder-row' : 'reorder-heading'}
        style={[
          styles.row,
          !isStep && styles.headingRow,
          isStep && block >= 0 && styles.nestedRow,
          {
            top: index * ROW,
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
          style,
        ]}
      >
        {body}
      </Animated.View>
    </GestureDetector>
  );
}

function RenameInput({
  title,
  theme,
  onDone,
}: {
  title: string;
  theme: Theme;
  onDone(title: string): void;
}) {
  const [draft, setDraft] = useState(title);
  return (
    <DetailInput
      testID="milestone-rename-input"
      value={draft}
      onChangeText={setDraft}
      autoFocus
      selectTextOnFocus
      accessibilityLabel="Milestone name"
      onSubmitEditing={(event) =>
        onDone((event.nativeEvent.text ?? draft).trim())
      }
      onBlur={() => onDone(draft.trim())}
      style={[styles.text, styles.heading, { color: theme.textPrimary }]}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headingRow: {
    borderBottomWidth: 0,
  },
  // Steps sit a little in from their milestone heading, like a chapter.
  nestedRow: {
    paddingLeft: 14,
  },
  text: {
    flex: 1,
    fontSize: 15,
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'stretch',
  },
  heading: {
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  looseHeading: {
    fontSize: 13,
    fontWeight: '600',
  },
  handle: {
    width: 40,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
    cursor: 'grab',
  },
});
