import Feather from '@expo/vector-icons/Feather';
import { useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { menuTriggerProps, PANEL_PRESS_MS } from '@/components/goal-menu';
import type { Goal, HistoryEntry } from '@/goals/goals';
import type { Theme } from '@/theme/tokens';

import { AddEntryButton, EntryForm } from './entry-form';
import {
  type BlockState,
  type BlockView,
  blockLevel,
  blockState,
  countIn,
  type DayRange,
  dayCounts,
  goalRange,
  type HistoryView,
  monthName,
  monthsOfYear,
  nextPeriod,
  openingDay,
  periodOf,
  periodTitle,
  WEEKDAYS,
  weekRows,
} from './history-calendar';
import {
  dayFromKey,
  dayKey,
  dayLabel,
  historyDays,
  historyEntries,
} from './model';
import { SectionHeader } from './parts';

const TILE_WIDTH = 176;
const TILE_HEIGHT = 200;
const MONTHS_PER_ROW = 4;
const VIEWS: { key: HistoryView; label: string }[] = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
];

/** One finished step, as a plain row or as a tile in the strip. */
export function EntryLine({
  entry,
  theme,
  tintText,
  day,
  onMenu,
}: {
  entry: HistoryEntry;
  theme: Theme;
  tintText: string;
  /** Shown as a tile under this day label, instead of a plain row. */
  day?: string;
  onMenu(): void;
}) {
  const tile = day !== undefined;
  return (
    <Pressable
      testID="history-entry"
      accessibilityRole="button"
      accessibilityHint="Opens its details"
      {...menuTriggerProps(onMenu, onMenu, PANEL_PRESS_MS)}
      style={({ pressed, hovered }) => [
        styles.entry,
        tile && styles.tile,
        tile && { backgroundColor: theme.surfaceMuted },
        (pressed || hovered) && styles.entryActive,
      ]}
    >
      {tile ? (
        <Text style={[styles.dayLabel, { color: theme.textSecondary }]}>
          {day}
        </Text>
      ) : null}
      <View style={styles.entryRow}>
        <Feather
          name="check"
          size={tile ? 12 : 14}
          color={tintText}
          style={styles.entryCheck}
        />
        <View style={styles.entryBody}>
          <Text
            numberOfLines={tile ? 4 : undefined}
            style={[
              tile ? styles.entryTextSmall : styles.entryText,
              { color: theme.textPrimary },
            ]}
          >
            {entry.text}
          </Text>
          {entry.note ? (
            <Text
              numberOfLines={tile ? 2 : undefined}
              style={[
                tile ? styles.entryNoteSmall : styles.entryNote,
                { color: theme.textSecondary },
              ]}
            >
              {entry.note}
            </Text>
          ) : null}
          {entry.milestoneTitle || entry.resources?.length ? (
            <View style={styles.entryMeta}>
              {entry.milestoneTitle ? (
                <Text
                  testID="entry-milestone"
                  numberOfLines={1}
                  style={[styles.entryMilestone, { color: theme.textMuted }]}
                >
                  {entry.milestoneTitle}
                </Text>
              ) : null}
              {entry.resources?.length ? (
                <View style={styles.entryLinks}>
                  <Feather name="link-2" size={11} color={theme.textMuted} />
                  <Text
                    style={[styles.entryMilestone, { color: theme.textMuted }]}
                  >
                    {entry.resources.length}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Every finished step side by side, newest on the right. */
function HistoryStrip({
  goal,
  now,
  theme,
  tintText,
  onMenu,
}: {
  goal: Goal;
  now: Date;
  theme: Theme;
  tintText: string;
  onMenu(entry: HistoryEntry): void;
}) {
  const entries = historyEntries(goal);
  const strip = useRef<ScrollViewInstance>(null);
  const seen = useRef(false);
  if (entries.length === 0) {
    return (
      <Text style={[styles.empty, { color: theme.textMuted }]}>
        Finish a step and it shows up here, newest on the right.
      </Text>
    );
  }
  return (
    <ScrollView
      ref={strip}
      testID="history-strip"
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.stripScroll}
      contentContainerStyle={styles.strip}
      // Newest is on the right, so start there.
      onContentSizeChange={() => {
        strip.current?.scrollToEnd({ animated: seen.current });
        seen.current = true;
      }}
    >
      {entries.map((entry) => (
        <EntryLine
          key={entry.id}
          entry={entry}
          theme={theme}
          tintText={tintText}
          day={dayLabel(dayKey(new Date(entry.doneAt)), now)}
          onMenu={() => onMenu(entry)}
        />
      ))}
    </ScrollView>
  );
}

/** What History shows: a view, and the day it is on (null: where it is now). */
export interface HistoryLook {
  view: HistoryView;
  day: string | null;
}

/**
 * The goal's history: every step side by side (Day), or a block per day in
 * rows of a week, which add up to months and years.
 */
export function HistoryTab({
  goal,
  now,
  theme,
  tintText,
  look,
  onLook,
  onSeeAll,
  onAdd,
  onFocus,
  onMenu,
}: {
  goal: Goal;
  now: Date;
  theme: Theme;
  tintText: string;
  look: HistoryLook;
  onLook(look: HistoryLook): void;
  onSeeAll(): void;
  onAdd(day: string, text: string, note: string): void;
  /** The form was opened, so it should clear the keyboard. */
  onFocus(): void;
  onMenu(entry: HistoryEntry): void;
}) {
  const { view } = look;
  const finished = goal.history?.length ?? 0;
  return (
    <View style={styles.tab}>
      <View accessibilityRole="tablist" style={styles.views}>
        {VIEWS.map(({ key, label }) => (
          <Pressable
            key={key}
            testID={`history-view-${key}`}
            accessibilityRole="tab"
            aria-selected={key === view}
            onPress={() => onLook({ ...look, view: key })}
            hitSlop={{ top: 8, bottom: 8 }}
            style={({ pressed, hovered }) => [
              styles.view,
              (key === view || pressed || hovered) && {
                backgroundColor: theme.surfaceMuted,
              },
            ]}
          >
            <Text
              style={[
                styles.viewText,
                {
                  color: key === view ? theme.textPrimary : theme.textSecondary,
                },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      {view === 'day' ? (
        <View style={styles.dayView}>
          <SectionHeader
            title={
              finished === 0 ? 'Nothing finished yet' : `${finished} finished`
            }
            theme={theme}
            testID="history-see-all"
            icon={null}
            onAction={onSeeAll}
          />
          <HistoryStrip
            goal={goal}
            now={now}
            theme={theme}
            tintText={tintText}
            onMenu={onMenu}
          />
        </View>
      ) : (
        <HistoryBlocks
          goal={goal}
          now={now}
          theme={theme}
          view={view}
          day={look.day}
          onLook={onLook}
          onAdd={onAdd}
          onFocus={onFocus}
          onMenu={onMenu}
        />
      )}
    </View>
  );
}

function HistoryBlocks({
  goal,
  now,
  theme,
  view,
  day,
  onLook,
  onAdd,
  onFocus,
  onMenu,
}: {
  goal: Goal;
  now: Date;
  theme: Theme;
  view: BlockView;
  day: string | null;
  onLook(look: HistoryLook): void;
  onAdd(day: string, text: string, note: string): void;
  /** The form was opened, so it should clear the keyboard. */
  onFocus(): void;
  onMenu(entry: HistoryEntry): void;
}) {
  const today = dayKey(now);
  const range = goalRange(goal, now);
  const counts = useMemo(() => dayCounts(goal), [goal]);
  // Now, or the end of a goal that is already done.
  const current = [today, range.last].sort()[0] ?? today;
  const shown =
    day ?? openingDay(periodOf(view, current), counts, range, today);
  const period = periodOf(view, shown);
  const total = countIn(counts, period);
  const look: BlockLook = {
    theme,
    counts,
    range,
    today,
  };
  const goTo = (next: BlockView, to: DayRange) =>
    onLook({ view: next, day: openingDay(to, counts, range, today) });
  const arrow = (step: -1 | 1) => {
    const to = nextPeriod(view, shown, step, range);
    return (
      <Pressable
        testID={step < 0 ? 'history-earlier' : 'history-later'}
        accessibilityRole="button"
        accessibilityLabel={`${step < 0 ? 'Previous' : 'Next'} ${view}`}
        disabled={!to}
        onPress={() => to && goTo(view, to)}
        hitSlop={6}
        style={({ pressed, hovered }) => [
          styles.arrow,
          (pressed || hovered) && { backgroundColor: theme.surfaceMuted },
          !to && styles.arrowOff,
        ]}
      >
        <Feather
          name={step < 0 ? 'chevron-left' : 'chevron-right'}
          size={18}
          color={theme.textSecondary}
        />
      </Pressable>
    );
  };
  return (
    <View style={styles.blocks}>
      <View style={styles.periodRow}>
        <View>
          <Text
            testID="history-period"
            style={[styles.period, { color: theme.textPrimary }]}
          >
            {periodTitle(view, shown)}
          </Text>
          <Text
            testID="history-period-count"
            style={[styles.periodCount, { color: theme.textMuted }]}
          >
            {total} finished
          </Text>
        </View>
        <View style={styles.arrows}>
          {arrow(-1)}
          {arrow(1)}
        </View>
      </View>
      {view === 'year' ? (
        <YearBlocks
          year={shown}
          look={look}
          onMonth={(month) => goTo('month', periodOf('month', month))}
        />
      ) : (
        <>
          <DayBlocks
            view={view}
            selected={shown}
            look={look}
            onDay={(key) => onLook({ view, day: key })}
          />
          <DayEntries
            goal={goal}
            day={shown}
            now={now}
            theme={theme}
            onAdd={onAdd}
            onFocus={onFocus}
            onMenu={onMenu}
          />
        </>
      )}
    </View>
  );
}

/** What every block needs to know to draw itself. */
interface BlockLook {
  theme: Theme;
  counts: ReadonlyMap<string, number>;
  range: DayRange;
  today: string;
}

/** The color behind a block: only an outline while the day is still ahead. */
function BlockFill({
  state,
  radius,
  look,
}: {
  state: BlockState;
  radius: number;
  look: BlockLook;
}) {
  if (state === 'outside') return null;
  if (state === 'ahead') {
    return (
      <View
        style={[
          styles.fill,
          styles.ahead,
          { borderRadius: radius, borderColor: look.theme.border },
        ]}
      />
    );
  }
  return (
    <View
      style={[
        styles.fill,
        {
          borderRadius: radius,
          backgroundColor: look.theme.history[blockLevel(state.count)].fill,
        },
      ]}
    />
  );
}

/** A week or a month: a block per day with its number, seven to a row. */
function DayBlocks({
  view,
  selected,
  look,
  onDay,
}: {
  view: 'week' | 'month';
  selected: string;
  look: BlockLook;
  onDay(key: string): void;
}) {
  const { theme, counts, range, today } = look;
  return (
    <View testID={`history-${view}`} style={styles.dayGrid}>
      <View style={styles.week}>
        {WEEKDAYS.map((letter, at) => (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed weekdays, and their letters repeat
            key={at}
            style={[styles.weekday, { color: theme.textMuted }]}
          >
            {letter}
          </Text>
        ))}
      </View>
      {weekRows(view, selected).map((row, at) => (
        <View key={row.find(Boolean) ?? at} style={styles.week}>
          {row.map((key, spot) => {
            // biome-ignore lint/suspicious/noArrayIndexKey: blanks only have a spot
            if (key === null) return <View key={spot} style={styles.dayCell} />;
            const state = blockState(key, counts, range, today);
            const count = typeof state === 'object' ? state.count : 0;
            const muted = state === 'outside' || state === 'ahead';
            return (
              <Pressable
                key={key}
                testID={`history-block-${key}`}
                accessibilityRole="button"
                accessibilityLabel={`${dayName(key)}, ${
                  state === 'ahead' ? 'still to come' : `${count} finished`
                }`}
                aria-selected={key === selected}
                disabled={state === 'outside'}
                onPress={() => onDay(key)}
                style={({ pressed }) => [
                  styles.dayCell,
                  view === 'week' && styles.dayCellTall,
                  {
                    borderColor:
                      key === selected ? theme.textPrimary : 'transparent',
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <BlockFill state={state} radius={8} look={look} />
                <Text
                  style={[
                    styles.dayNumber,
                    {
                      color: muted
                        ? theme.textMuted
                        : theme.history[blockLevel(count)].text,
                    },
                    state === 'outside' && styles.outside,
                    key === today && styles.todayNumber,
                  ]}
                >
                  {dayFromKey(key).getDate()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const dayName = (key: string) => {
  const date = dayFromKey(key);
  return `${monthName(date.getMonth())} ${date.getDate()}`;
};

/** Twelve small months. Tapping one opens it. */
function YearBlocks({
  year,
  look,
  onMonth,
}: {
  year: string;
  look: BlockLook;
  onMonth(month: string): void;
}) {
  const { theme, counts, range, today } = look;
  const months = monthsOfYear(year);
  const rows: string[][] = [];
  for (let at = 0; at < months.length; at += MONTHS_PER_ROW) {
    rows.push(months.slice(at, at + MONTHS_PER_ROW));
  }
  return (
    <View testID="history-year" style={styles.year}>
      {rows.map((row) => (
        <View key={row[0]} style={styles.yearRow}>
          {row.map((month) => {
            const period = periodOf('month', month);
            const outside =
              period.last < range.first || period.first > range.last;
            const name = monthName(dayFromKey(month).getMonth());
            return (
              <Pressable
                key={month}
                testID={`history-month-${month.slice(0, 7)}`}
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${countIn(counts, period)} finished`}
                disabled={outside}
                onPress={() => onMonth(month)}
                style={({ pressed, hovered }) => [
                  styles.month,
                  (pressed || hovered) && {
                    backgroundColor: theme.surfaceMuted,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.monthName,
                    { color: outside ? theme.textMuted : theme.textSecondary },
                    outside && styles.outside,
                  ]}
                >
                  {name.slice(0, 3)}
                </Text>
                {weekRows('month', month).map((week, at) => (
                  <View key={week.find(Boolean) ?? at} style={styles.miniWeek}>
                    {week.map((key, spot) => (
                      <View key={key ?? spot} style={styles.miniCell}>
                        {key === null ? null : outside ||
                          blockState(key, counts, range, today) ===
                            'outside' ? (
                          <View
                            style={[
                              styles.fill,
                              styles.miniOutside,
                              { backgroundColor: theme.surfaceMuted },
                            ]}
                          />
                        ) : (
                          <BlockFill
                            state={blockState(key, counts, range, today)}
                            radius={2}
                            look={look}
                          />
                        )}
                      </View>
                    ))}
                  </View>
                ))}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** What was finished on the chosen day. */
function DayEntries({
  goal,
  day,
  now,
  theme,
  onAdd,
  onFocus,
  onMenu,
}: {
  goal: Goal;
  day: string;
  now: Date;
  theme: Theme;
  onAdd(day: string, text: string, note: string): void;
  /** The form was opened, so it should clear the keyboard. */
  onFocus(): void;
  onMenu(entry: HistoryEntry): void;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const entries = historyDays(goal).find(({ key }) => key === day)?.entries;
  const ahead = day > dayKey(now);
  const label = dayLabel(day, now);
  return (
    <View testID="history-day-entries" style={styles.dayEntries}>
      <View style={styles.dayHeader}>
        <Text style={[styles.dayTitle, { color: theme.textSecondary }]}>
          {label}
        </Text>
        {ahead ? null : (
          <AddEntryButton
            day={label}
            theme={theme}
            onPress={() => setAdding(adding === day ? null : day)}
          />
        )}
      </View>
      {entries?.map((entry) => (
        <EntryLine
          key={entry.id}
          entry={entry}
          theme={theme}
          // The darker green is hard to see on a dark card.
          tintText={theme.history[theme.dark ? 'some' : 'many'].fill}
          onMenu={() => onMenu(entry)}
        />
      ))}
      {adding === day ? (
        <EntryForm
          key={day}
          theme={theme}
          onFocus={onFocus}
          onDone={(result) => {
            setAdding(null);
            if (result) onAdd(day, result.text, result.note);
          }}
        />
      ) : entries ? null : (
        <Text style={[styles.empty, { color: theme.textMuted }]}>
          {ahead ? 'Still to come' : 'Nothing finished'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tab: {
    gap: 14,
  },
  views: {
    flexDirection: 'row',
    gap: 4,
    // The words line up with the edge, not the pill behind them.
    marginHorizontal: -12,
  },
  view: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    justifyContent: 'center',
  },
  viewText: {
    fontSize: 13,
    fontWeight: '500',
  },
  dayView: {
    gap: 6,
  },
  blocks: {
    gap: 12,
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  period: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
  },
  periodCount: {
    fontSize: 13,
    lineHeight: 18,
  },
  arrows: {
    flexDirection: 'row',
    gap: 4,
    marginRight: -8,
  },
  arrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowOff: {
    opacity: 0.3,
  },
  // The room for a selected ring sits outside the edge blocks.
  dayGrid: {
    marginHorizontal: -3,
  },
  week: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    marginBottom: 4,
  },
  dayCell: {
    flex: 1,
    height: 40,
    padding: 1.5,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellTall: {
    height: 52,
  },
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  ahead: {
    borderWidth: 1,
  },
  dayNumber: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  todayNumber: {
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  outside: {
    opacity: 0.5,
  },
  dayEntries: {
    gap: 10,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  year: {
    gap: 6,
    marginHorizontal: -6,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  month: {
    flex: 1,
    gap: 2,
    padding: 6,
    borderRadius: 10,
  },
  monthName: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 2,
  },
  miniWeek: {
    flexDirection: 'row',
    gap: 2,
  },
  miniCell: {
    flex: 1,
    aspectRatio: 1,
  },
  miniOutside: {
    borderRadius: 2,
    opacity: 0.6,
  },
  empty: {
    fontSize: 14,
    lineHeight: 20,
  },
  // The strip runs to the card's edges, so cards slide out of view there.
  stripScroll: {
    marginHorizontal: -20,
  },
  // Tiles share one height, so the row reads as even tiles instead
  // of a ragged edge with a gap under the short ones.
  strip: {
    gap: 8,
    alignItems: 'stretch',
    paddingHorizontal: 20,
  },
  tile: {
    width: TILE_WIDTH,
    minHeight: TILE_HEIGHT,
    borderRadius: 16,
    padding: 12,
  },
  dayLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 2,
  },
  entry: {
    gap: 6,
  },
  entryActive: {
    opacity: 0.7,
  },
  entryRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
  },
  entryCheck: {
    marginTop: 3,
  },
  entryBody: {
    flex: 1,
    gap: 2,
  },
  entryText: {
    fontSize: 15,
    lineHeight: 20,
  },
  entryTextSmall: {
    fontSize: 14,
    lineHeight: 19,
  },
  entryNote: {
    fontSize: 14,
    lineHeight: 19,
  },
  entryNoteSmall: {
    fontSize: 12,
    lineHeight: 16,
  },
  entryMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  entryMilestone: {
    fontSize: 11,
    lineHeight: 15,
    flexShrink: 1,
  },
  entryLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
});
