import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import {
  Keyboard,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';

import {
  daysUntil,
  endOfDay,
  parseDeadline,
  shortDate,
} from '@/goals/deadline-parse';
import {
  type Goal,
  type HistoryEntry,
  newGoalId,
  type Step,
} from '@/goals/goals';
import {
  linkHost,
  NEW_DOC_URL,
  parseLink,
  type Resource,
  type ResourceKind,
  resourceKind,
  resourceTitle,
  suggestedPlaceholders,
} from '@/goals/resources';
import { DURATION, GLIDE } from '@/theme/motion';
import type { Theme } from '@/theme/tokens';

import { dayWord, milestonesInOrder } from './model';
import { DetailInput } from './parts';

export type PanelTarget =
  { kind: 'step'; step: Step } | { kind: 'entry'; entry: HistoryEntry };

const KIND_ICONS: Record<ResourceKind, keyof typeof Ionicons.glyphMap> = {
  'google-doc': 'document-text-outline',
  'google-sheet': 'grid-outline',
  'google-slides': 'easel-outline',
  'google-drive': 'folder-outline',
  notability: 'create-outline',
  arxiv: 'school-outline',
  youtube: 'logo-youtube',
  github: 'logo-github',
  link: 'link-outline',
};

export function resourceIcon(
  resource: Resource,
): keyof typeof Ionicons.glyphMap {
  return resource.url
    ? KIND_ICONS[resourceKind(resource.url)]
    : 'add-circle-outline';
}

/** A link-count badge for a step or entry with resources. */
export function ResourceBadge({
  count,
  theme,
  onPress,
}: {
  count: number;
  theme: Theme;
  onPress?(): void;
}) {
  if (count === 0) return null;
  return (
    <Pressable
      testID="resource-badge"
      accessibilityRole="button"
      accessibilityLabel={`${count} ${count === 1 ? 'resource' : 'resources'}, open`}
      onPress={onPress}
      hitSlop={8}
      style={({ hovered }) => [
        styles.badge,
        hovered && { backgroundColor: theme.surfaceMuted },
      ]}
    >
      <Feather name="link-2" size={12} color={theme.textMuted} />
      <Text style={[styles.badgeText, { color: theme.textMuted }]}>
        {count}
      </Text>
    </Pressable>
  );
}

/**
 * A step's panel: its text, when it was added (and finished), its
 * day and resources, then Focus or Not done, Edit, Move and Delete.
 */
export function StepPanel({
  target,
  goal,
  theme,
  tintText,
  tintFill,
  now,
  onDue,
  onFocus,
  onUnfinish,
  onResources,
  onEdit,
  onMove,
  onDelete,
  onClose,
}: {
  target: PanelTarget;
  goal: Goal;
  theme: Theme;
  tintText: string;
  tintFill: string;
  now: Date;
  /** Plans the step for a day (ISO), or for later with null. */
  onDue(due: string | null): void;
  /** Makes the step the focus; hidden when not given. */
  onFocus?(): void;
  /** Puts a finished step back in the plan; hidden when not given. */
  onUnfinish?(): void;
  onResources(resources: Resource[]): void;
  onEdit(): void;
  onMove(milestoneId: string | null): void;
  onDelete(): void;
  onClose(): void;
}) {
  const [moving, setMoving] = useState(false);
  const [adding, setAdding] = useState(false);
  const item = target.kind === 'step' ? target.step : target.entry;
  const resources = item.resources ?? [];
  const milestones = milestonesInOrder(goal);
  const date = (iso: string | undefined) => {
    const parsed = iso ? new Date(iso) : null;
    return parsed && !Number.isNaN(parsed.getTime())
      ? shortDate(parsed, now, false)
      : null;
  };
  const milestoneName =
    target.kind === 'step'
      ? milestones.find((m) => m.id === target.step.milestoneId)?.title
      : target.entry.milestoneTitle;
  const added = date(
    target.kind === 'step' ? target.step.createdAt : target.entry.addedAt,
  );
  const finished = target.kind === 'entry' ? date(target.entry.doneAt) : null;
  const meta = [
    milestoneName,
    added ? `Added ${added}` : null,
    finished ? `Finished ${finished}` : null,
  ].filter(Boolean);
  const suggestions = suggestedPlaceholders(item.text, resources);
  const currentMilestone =
    target.kind === 'step' ? (target.step.milestoneId ?? null) : null;

  const update = (id: string, patch: Partial<Resource>) =>
    onResources(resources.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const add = (resource: Omit<Resource, 'id'>) =>
    onResources([...resources, { id: newGoalId(), ...resource }]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View
        entering={FadeIn.duration(DURATION.short).easing(GLIDE)}
        style={StyleSheet.absoluteFill}
      >
        <Pressable
          testID="step-panel-backdrop"
          accessibilityLabel="Close panel"
          onPress={onClose}
          style={[
            StyleSheet.absoluteFill,
            styles.dim,
            {
              backgroundColor: theme.dark
                ? 'rgba(0,0,0,0.45)'
                : 'rgba(20,20,24,0.14)',
            },
          ]}
        />
      </Animated.View>
      <View pointerEvents="box-none" style={styles.sheetSpace}>
        <Animated.View
          testID="step-panel"
          entering={SlideInDown.duration(DURATION.short).easing(GLIDE)}
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.sheetContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.head}>
              <View style={styles.headText}>
                <Text
                  numberOfLines={3}
                  style={[styles.title, { color: theme.textPrimary }]}
                >
                  {item.text}
                </Text>
                {meta.length > 0 ? (
                  <Text
                    testID="step-panel-meta"
                    style={[styles.meta, { color: theme.textMuted }]}
                  >
                    {meta.join(' · ')}
                  </Text>
                ) : null}
              </View>
              <Pressable
                testID="step-panel-close"
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={onClose}
                hitSlop={8}
                style={({ hovered, pressed }) => [
                  styles.iconButton,
                  (hovered || pressed) && {
                    backgroundColor: theme.surfaceMuted,
                  },
                ]}
              >
                <Feather name="x" size={18} color={theme.textSecondary} />
              </Pressable>
            </View>

            {target.kind === 'step' ? (
              <WhenSection
                due={target.step.due ?? null}
                theme={theme}
                tintText={tintText}
                tintFill={tintFill}
                now={now}
                onDue={onDue}
              />
            ) : null}

            <View style={styles.section}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Resources
              </Text>
              {resources.length === 0 && !adding ? (
                <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                  Link the docs, papers or notes this step needs.
                </Text>
              ) : null}
              {resources.map((resource) =>
                resource.url ? (
                  <LinkRow
                    key={resource.id}
                    resource={resource}
                    url={resource.url}
                    theme={theme}
                    tintText={tintText}
                    tintFill={tintFill}
                    onRemove={() =>
                      onResources(resources.filter((r) => r.id !== resource.id))
                    }
                  />
                ) : (
                  <PlaceholderRow
                    key={resource.id}
                    resource={resource}
                    theme={theme}
                    tintText={tintText}
                    onFill={(url) => update(resource.id, { url })}
                    onRemove={() =>
                      onResources(resources.filter((r) => r.id !== resource.id))
                    }
                  />
                ),
              )}
              {suggestions.length > 0 ? (
                <View style={styles.suggestions}>
                  {suggestions.map((title) => (
                    <Pressable
                      key={title}
                      testID="resource-suggestion"
                      accessibilityRole="button"
                      accessibilityLabel={`Add placeholder ${title}`}
                      onPress={() => add({ title })}
                      style={({ hovered, pressed }) => [
                        styles.suggestion,
                        { borderColor: theme.textMuted },
                        (hovered || pressed) && styles.suggestionActive,
                      ]}
                    >
                      <Feather
                        name="plus"
                        size={12}
                        color={theme.textSecondary}
                      />
                      <Text
                        style={[
                          styles.suggestionText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {title}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {adding ? (
                <AddResourceForm
                  theme={theme}
                  onAdd={(resource) => {
                    add(resource);
                    setAdding(false);
                  }}
                  onCancel={() => setAdding(false)}
                />
              ) : (
                <Pressable
                  testID="resource-add"
                  accessibilityRole="button"
                  accessibilityLabel="Add a resource"
                  onPress={() => setAdding(true)}
                  hitSlop={6}
                  style={({ hovered, pressed }) => [
                    styles.addResource,
                    (hovered || pressed) && {
                      backgroundColor: theme.surfaceMuted,
                    },
                  ]}
                >
                  <Feather name="plus" size={15} color={theme.textSecondary} />
                  <Text
                    style={[
                      styles.addResourceText,
                      { color: theme.textSecondary },
                    ]}
                  >
                    Add a resource
                  </Text>
                </Pressable>
              )}
            </View>

            {moving ? (
              <View testID="move-list" style={styles.section}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Move to
                </Text>
                {[
                  { id: null, title: 'No milestone' },
                  ...milestones.map((m) => ({ id: m.id, title: m.title })),
                ].map((option) => {
                  const here = option.id === currentMilestone;
                  return (
                    <Pressable
                      key={option.id ?? 'none'}
                      testID="move-option"
                      accessibilityRole="button"
                      accessibilityState={{ selected: here }}
                      onPress={() =>
                        here ? setMoving(false) : onMove(option.id)
                      }
                      style={({ hovered, pressed }) => [
                        styles.moveOption,
                        { backgroundColor: theme.surfaceMuted },
                        (hovered || pressed) && { opacity: 0.75 },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.moveText,
                          {
                            color:
                              option.id === null
                                ? theme.textSecondary
                                : theme.textPrimary,
                          },
                        ]}
                      >
                        {option.title}
                      </Text>
                      {here ? (
                        <Feather name="check" size={16} color={tintText} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.actions}>
              {onFocus ? (
                <Action
                  label="Focus"
                  icon="target"
                  theme={theme}
                  onPress={onFocus}
                />
              ) : null}
              {onUnfinish ? (
                <Action
                  label="Not done"
                  icon="rotate-ccw"
                  theme={theme}
                  onPress={onUnfinish}
                />
              ) : null}
              <Action
                label="Edit"
                icon="edit-2"
                theme={theme}
                onPress={onEdit}
              />
              {target.kind === 'step' && milestones.length > 0 ? (
                <Action
                  label="Move"
                  icon="corner-down-right"
                  theme={theme}
                  active={moving}
                  onPress={() => setMoving((on) => !on)}
                />
              ) : null}
              <Action
                label="Delete"
                icon="trash-2"
                theme={theme}
                danger
                onPress={onDelete}
              />
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </View>
  );
}

/** The day a step is planned for: one tap, or typed. */
function WhenSection({
  due,
  theme,
  tintText,
  tintFill,
  now,
  onDue,
}: {
  due: string | null;
  theme: Theme;
  tintText: string;
  tintFill: string;
  now: Date;
  onDue(due: string | null): void;
}) {
  const [draft, setDraft] = useState('');
  const inDays = (days: number) =>
    endOfDay(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + days),
    ).toISOString();
  const days = due ? daysUntil(new Date(due), now) : null;
  const options = [
    { id: 'today', label: 'Today', due: inDays(0), on: days === 0 },
    { id: 'tomorrow', label: 'Tomorrow', due: inDays(1), on: days === 1 },
    { id: 'next-week', label: 'Next week', due: inDays(7), on: days === 7 },
    { id: 'later', label: 'Later', due: null, on: due === null },
  ];
  // A day none of the chips stand for gets a chip of its own.
  if (due && !options.some((option) => option.on)) {
    options.unshift({ id: 'other', label: dayWord(due, now), due, on: true });
  }
  const read = (text: string) => {
    const parsed = parseDeadline(text, now);
    return parsed ? endOfDay(parsed.latest).toISOString() : null;
  };
  const guess = read(draft);
  const accept = (day: string | null) => {
    if (!day) return;
    onDue(day);
    setDraft('');
    Keyboard.dismiss();
  };
  return (
    <View testID="step-when" style={styles.section}>
      <Text style={[styles.label, { color: theme.textSecondary }]}>When</Text>
      <View style={styles.suggestions}>
        {options.map((option) => (
          <Pressable
            key={option.id}
            testID={`when-${option.id}`}
            accessibilityRole="button"
            aria-selected={option.on}
            onPress={() => onDue(option.due)}
            style={({ hovered, pressed }) => [
              styles.whenChip,
              {
                backgroundColor: option.on ? tintFill : theme.surfaceMuted,
              },
              (hovered || pressed) && { opacity: 0.75 },
            ]}
          >
            <Text
              style={[
                styles.whenText,
                { color: option.on ? tintText : theme.textSecondary },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={[styles.whenField, { backgroundColor: theme.surfaceMuted }]}>
        <DetailInput
          testID="when-input"
          value={draft}
          onChangeText={setDraft}
          placeholder="Or type a day, like fri or mar 3"
          placeholderTextColor={theme.textMuted}
          accessibilityLabel="Type a day"
          submitBehavior="submit"
          onSubmitEditing={(event) =>
            accept(read(event.nativeEvent.text ?? draft))
          }
          style={[styles.whenInput, { color: theme.textPrimary }]}
        />
        {guess ? (
          <Pressable
            testID="when-suggestion"
            accessibilityRole="button"
            accessibilityLabel={`Plan for ${dayWord(guess, now)}`}
            onPress={() => accept(guess)}
            hitSlop={6}
            style={({ pressed }) => [
              styles.whenGuess,
              { backgroundColor: tintFill, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Feather name="corner-down-left" size={12} color={tintText} />
            <Text style={[styles.whenText, { color: tintText }]}>
              {dayWord(guess, now)}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Action({
  label,
  icon,
  theme,
  danger,
  active,
  onPress,
}: {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  theme: Theme;
  danger?: boolean;
  active?: boolean;
  onPress(): void;
}) {
  const color = danger ? theme.danger : theme.textPrimary;
  return (
    <Pressable
      testID={`step-panel-${label.toLowerCase()}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ hovered, pressed }) => [
        styles.action,
        { backgroundColor: theme.surfaceMuted },
        active && { borderColor: theme.textMuted },
        (hovered || pressed) && { opacity: 0.75 },
      ]}
    >
      <Feather name={icon} size={15} color={color} />
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function LinkRow({
  resource,
  url,
  theme,
  tintText,
  tintFill,
  onRemove,
}: {
  resource: Resource;
  url: string;
  theme: Theme;
  tintText: string;
  tintFill: string;
  onRemove(): void;
}) {
  const title = resourceTitle(resource);
  const host = linkHost(url);
  return (
    <View testID="resource-link" style={styles.resourceRow}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open ${title}`}
        onPress={() => {
          Linking.openURL(url).catch(() => {});
        }}
        style={({ hovered, pressed }) => [
          styles.resourceMain,
          (hovered || pressed) && { backgroundColor: theme.surfaceMuted },
        ]}
      >
        <View style={[styles.resourceIcon, { backgroundColor: tintFill }]}>
          <Ionicons name={resourceIcon(resource)} size={16} color={tintText} />
        </View>
        <View style={styles.resourceText}>
          <Text
            numberOfLines={1}
            style={[styles.resourceTitle, { color: theme.textPrimary }]}
          >
            {title}
          </Text>
          {host && host !== title ? (
            <Text
              numberOfLines={1}
              style={[styles.resourceHost, { color: theme.textMuted }]}
            >
              {host}
            </Text>
          ) : null}
        </View>
        <Feather name="arrow-up-right" size={15} color={theme.textMuted} />
      </Pressable>
      <RemoveButton title={title} theme={theme} onPress={onRemove} />
    </View>
  );
}

function RemoveButton({
  title,
  theme,
  onPress,
}: {
  title: string;
  theme: Theme;
  onPress(): void;
}) {
  return (
    <Pressable
      testID="resource-remove"
      accessibilityRole="button"
      accessibilityLabel={`Remove ${title}`}
      onPress={onPress}
      hitSlop={6}
      style={({ hovered, pressed }) => [
        styles.iconButton,
        (hovered || pressed) && { backgroundColor: theme.surfaceMuted },
      ]}
    >
      <Feather name="x" size={15} color={theme.textMuted} />
    </Pressable>
  );
}

/** A named slot for a doc that does not exist yet. Pasting a link fills it. */
function PlaceholderRow({
  resource,
  theme,
  tintText,
  onFill,
  onRemove,
}: {
  resource: Resource;
  theme: Theme;
  tintText: string;
  onFill(url: string): void;
  onRemove(): void;
}) {
  const [linking, setLinking] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(false);
  const title = resourceTitle(resource);
  const submit = (text: string) => {
    const url = parseLink(text);
    if (url) onFill(url);
    else setError(true);
  };
  return (
    <View
      testID="resource-placeholder"
      style={[styles.placeholder, { borderColor: theme.border }]}
    >
      <View style={styles.resourceRow}>
        <View style={styles.placeholderMain}>
          <View
            style={[
              styles.resourceIcon,
              styles.hollowIcon,
              { borderColor: theme.textMuted },
            ]}
          >
            <Feather name="file" size={14} color={theme.textMuted} />
          </View>
          <View style={styles.resourceText}>
            <Text
              numberOfLines={1}
              style={[styles.resourceTitle, { color: theme.textSecondary }]}
            >
              {title}
            </Text>
            <Text style={[styles.resourceHost, { color: theme.textMuted }]}>
              No link yet
            </Text>
          </View>
        </View>
        <RemoveButton title={title} theme={theme} onPress={onRemove} />
      </View>
      {linking ? (
        <View>
          <DetailInput
            testID="placeholder-link-input"
            value={draft}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="Paste a link"
            placeholderTextColor={theme.textMuted}
            onChangeText={(text) => {
              setError(false);
              // A paste lands all at once: fill the slot straight away.
              const url = parseLink(text);
              if (url && text.length - draft.length > 4) {
                onFill(url);
                return;
              }
              setDraft(text);
            }}
            submitBehavior="submit"
            onSubmitEditing={(event) => submit(event.nativeEvent.text ?? draft)}
            style={[
              styles.inlineInput,
              { color: theme.textPrimary, backgroundColor: theme.surfaceMuted },
            ]}
          />
          {error ? (
            <Text style={[styles.hint, { color: theme.textMuted }]}>
              That does not look like a link
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={styles.placeholderActions}>
          <SmallButton
            testID="placeholder-add-link"
            label="Add link"
            icon="link-2"
            color={tintText}
            theme={theme}
            onPress={() => setLinking(true)}
          />
          <SmallButton
            testID="placeholder-create-doc"
            label="Create doc"
            icon="file-plus"
            color={theme.textSecondary}
            theme={theme}
            onPress={() => {
              Linking.openURL(NEW_DOC_URL).catch(() => {});
              setLinking(true);
            }}
          />
        </View>
      )}
    </View>
  );
}

function SmallButton({
  testID,
  label,
  icon,
  color,
  theme,
  onPress,
}: {
  testID: string;
  label: string;
  icon: keyof typeof Feather.glyphMap;
  color: string;
  theme: Theme;
  onPress(): void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ hovered, pressed }) => [
        styles.smallButton,
        { backgroundColor: theme.surfaceMuted },
        (hovered || pressed) && { opacity: 0.75 },
      ]}
    >
      <Feather name={icon} size={13} color={color} />
      <Text style={[styles.smallButtonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/** Paste a link (and name it if you like), or type a name for a placeholder. */
function AddResourceForm({
  theme,
  onAdd,
  onCancel,
}: {
  theme: Theme;
  onAdd(resource: Omit<Resource, 'id'>): void;
  onCancel(): void;
}) {
  const [first, setFirst] = useState('');
  const [name, setName] = useState('');
  const url = parseLink(first);
  const save = (latestFirst = first, latestName = name) => {
    const link = parseLink(latestFirst);
    const title = latestName.trim();
    if (link) onAdd(title ? { url: link, title } : { url: link });
    else if (latestFirst.trim()) onAdd({ title: latestFirst.trim() });
  };
  return (
    <View
      testID="resource-form"
      style={[styles.form, { backgroundColor: theme.surfaceMuted }]}
    >
      <DetailInput
        testID="resource-input"
        value={first}
        onChangeText={setFirst}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Paste a link, or name a placeholder"
        placeholderTextColor={theme.textMuted}
        accessibilityLabel="Link or placeholder name"
        submitBehavior="submit"
        // Return adds it straight away; a link is named from its URL unless
        // the name field below was filled first.
        onSubmitEditing={(event) => save(event.nativeEvent.text ?? first)}
        style={[styles.formInput, { color: theme.textPrimary }]}
      />
      {url ? (
        <>
          <View style={[styles.rule, { backgroundColor: theme.border }]} />
          <DetailInput
            testID="resource-name-input"
            value={name}
            onChangeText={setName}
            placeholder="Name (optional)"
            placeholderTextColor={theme.textMuted}
            accessibilityLabel="Resource name"
            submitBehavior="submit"
            onSubmitEditing={(event) =>
              save(first, event.nativeEvent.text ?? name)
            }
            style={[styles.formInput, { color: theme.textPrimary }]}
          />
        </>
      ) : null}
      <View style={styles.formFooter}>
        <Text
          numberOfLines={1}
          style={[styles.formHint, { color: theme.textMuted }]}
        >
          {first.trim()
            ? url
              ? 'Adds a link'
              : 'Adds a placeholder to fill later'
            : ''}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          hitSlop={6}
          style={styles.textButton}
        >
          <Text style={[styles.textButtonLabel, { color: theme.textMuted }]}>
            Cancel
          </Text>
        </Pressable>
        <Pressable
          testID="resource-save"
          accessibilityRole="button"
          accessibilityState={{ disabled: !first.trim() }}
          onPress={() => save()}
          hitSlop={6}
          style={styles.textButton}
        >
          <Text
            style={[
              styles.textButtonLabel,
              styles.strong,
              { color: first.trim() ? theme.textPrimary : theme.textMuted },
            ]}
          >
            Add
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: {
    cursor: 'auto',
  },
  // The room the sheet may fill. A percentage maxHeight on the sheet itself
  // kept its old size on iPhone when the card grew as the keyboard closed.
  sheetSpace: {
    position: 'absolute',
    top: '12%',
    left: 10,
    right: 10,
    bottom: 10,
    justifyContent: 'flex-end',
  },
  sheet: {
    flexShrink: 1,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 8px 28px rgba(0, 0, 0, 0.18)',
    overflow: 'hidden',
  },
  sheetContent: {
    padding: 16,
    gap: 16,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  headText: {
    flex: 1,
    gap: 4,
    paddingTop: 4,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
  },
  meta: {
    fontSize: 13,
    lineHeight: 18,
  },
  iconButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  whenChip: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 16,
    justifyContent: 'center',
  },
  whenText: {
    fontSize: 13,
    fontWeight: '500',
  },
  whenField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingLeft: 12,
    paddingRight: 8,
  },
  whenInput: {
    flex: 1,
    fontSize: 15,
    minHeight: 40,
    paddingVertical: 8,
  },
  whenGuess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  resourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  resourceMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 6,
    marginHorizontal: -6,
    borderRadius: 12,
  },
  placeholderMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  resourceIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hollowIcon: {
    borderWidth: 1.2,
    borderStyle: 'dashed',
  },
  resourceText: {
    flex: 1,
    gap: 1,
  },
  resourceTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
  },
  resourceHost: {
    fontSize: 12,
    lineHeight: 16,
  },
  placeholder: {
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderRadius: 14,
    padding: 10,
    gap: 10,
  },
  placeholderActions: {
    flexDirection: 'row',
    gap: 8,
    paddingLeft: 42,
  },
  smallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
  },
  smallButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  inlineInput: {
    fontSize: 15,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  hint: {
    fontSize: 12,
    marginTop: 4,
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    opacity: 0.6,
  },
  suggestionActive: {
    opacity: 1,
  },
  suggestionText: {
    fontSize: 13,
    fontWeight: '500',
  },
  addResource: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginLeft: -8,
    borderRadius: 14,
  },
  addResourceText: {
    fontSize: 14,
    fontWeight: '500',
  },
  form: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingTop: 2,
    paddingBottom: 6,
  },
  formInput: {
    fontSize: 15,
    minHeight: 40,
    paddingVertical: 8,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
  },
  formFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  formHint: {
    flex: 1,
    fontSize: 12,
  },
  textButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  textButtonLabel: {
    fontSize: 15,
  },
  strong: {
    fontWeight: '600',
  },
  moveOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  moveText: {
    flex: 1,
    fontSize: 15,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  // Icon over label, so four fit side by side on a phone.
  action: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 58,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  actionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
