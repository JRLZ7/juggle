import { useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BubbleField, VISIBLE_BUBBLES } from '@/components/bubble-field';
import { CreateHost } from '@/components/create-host';
import { GoalMenu } from '@/components/goal-menu';
import { MoreGoals } from '@/components/more-goals';
import { SearchBar } from '@/components/search-bar';
import { type DeadlinePreset, matchesQuery, rankGoals } from '@/goals/goals';
import { useGoals } from '@/goals/use-goals';
import { layout, useTheme } from '@/theme/tokens';

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { goals, ready, add, rename, remove } = useGoals();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  // Center of the bubble area, where the iPhone create card flies on submit.
  const [fieldCenterY, setFieldCenterY] = useState<number | undefined>();
  const limit =
    Platform.OS === 'web' ? VISIBLE_BUBBLES.web : VISIBLE_BUBBLES.native;

  const { shown, hidden } = useMemo(() => {
    const ranked = rankGoals(goals, new Date());
    // The selected goal always takes a visible slot, bumping the least
    // relevant visible one, so a pick from the hidden list is seen.
    const picked = ranked.findIndex((goal) => goal.id === selectedId);
    const pinned = picked >= limit ? ranked[picked] : undefined;
    const others = pinned ? ranked.filter((goal) => goal !== pinned) : ranked;
    const top = pinned
      ? [...others.slice(0, limit - 1), pinned]
      : others.slice(0, limit);
    const rest = others.slice(pinned ? limit - 1 : limit);
    if (query.trim() === '') return { shown: top, hidden: rest };
    // Searching reaches every goal: matching hidden goals join the field.
    const found = rest.filter((goal) => matchesQuery(goal, query));
    return {
      shown: [...top, ...found],
      hidden: rest.filter((goal) => !found.includes(goal)),
    };
  }, [goals, limit, query, selectedId]);

  const onCreate = (text: string, preset: DeadlinePreset) => {
    add(text, preset);
  };

  const menuGoal = goals.find((goal) => goal.id === menuId) ?? null;
  const onDelete = (id: string) => {
    remove(id);
    setMenuId((current) => (current === id ? null : current));
    setSelectedId((current) => (current === id ? null : current));
  };

  const rootStyle = [styles.root, { backgroundColor: theme.background }];
  if (!ready) return <View style={rootStyle} />;

  return (
    <View
      style={[
        rootStyle,
        {
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 24,
          paddingLeft: insets.left + layout.screenPadding,
          paddingRight: insets.right + layout.screenPadding,
        },
      ]}
    >
      <View style={styles.search}>
        <SearchBar value={query} onChange={setQuery} />
      </View>
      <View
        style={styles.middle}
        onLayout={(event) => {
          const { y, height } = event.nativeEvent.layout;
          setFieldCenterY(y + height / 2);
        }}
      >
        <BubbleField
          goals={shown}
          query={query}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onOpenMenu={setMenuId}
        />
        <MoreGoals
          goals={hidden}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onOpenMenu={setMenuId}
        />
      </View>
      <CreateHost
        onCreate={onCreate}
        emptyState={goals.length === 0}
        flyTargetY={fieldCenterY}
      />
      <GoalMenu
        goal={menuGoal}
        onRename={rename}
        onDelete={onDelete}
        onClose={() => setMenuId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  search: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
  },
  middle: {
    flex: 1,
    marginVertical: 12,
    gap: 8,
  },
});
