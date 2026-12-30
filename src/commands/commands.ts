import type { AiAsk } from '@/ai/ask';
import { dayKey, dayWord, edits } from '@/components/details/model';
import {
  parseDeadline,
  shortDate,
  shortDeadline,
  whenFromParsed,
} from '@/goals/deadline-parse';
import {
  createGoal,
  deleteGoal,
  finishGoal,
  type Goal,
  type GoalDetails,
  goalTextError,
  matchesQuery,
  newGoalId,
  openGoals,
  openSteps,
  renameGoal,
  type Step,
  type TintName,
  updateGoal,
  validateGoalText,
} from '@/goals/goals';
import { setFocusStep } from '@/goals/plan';
import { rankByPriority, setFocus } from '@/goals/priority';
import { parseStep } from '@/goals/step-parse';

/**
 * Typed commands: "/verb what @ goal". What comes before the @ is the thing
 * itself, with its day last; what comes after is always a goal.
 */
export const COMMANDS = [
  { name: 'add goal', shape: 'name by june 3', like: 'Learn guitar by june 3' },
  { name: 'add step', shape: 'step fri @ goal', like: 'buy shoes fri @ run' },
  { name: 'add milestone', shape: 'name @ goal', like: 'Build a base @ run' },
  { name: 'add note', shape: 'note @ goal', like: 'felt good today @ run' },
  { name: 'add why', shape: 'reason @ goal', like: 'to prove I can @ run' },
  { name: 'log', shape: 'something you did @ goal', like: 'ran 5k @ run' },
  { name: 'done', shape: 'step, or @ goal', like: 'buy shoes' },
  { name: 'due', shape: 'step fri, or june 3 @ goal', like: 'buy shoes fri' },
  { name: 'focus', shape: 'step, or @ goal', like: 'buy shoes' },
  { name: 'rename', shape: 'new name @ goal', like: 'Run a marathon @ run' },
  { name: 'delete', shape: 'step, or @ goal', like: 'buy shoes' },
  { name: 'setup', shape: 'your goals, with AI', like: '' },
  { name: 'refine', shape: 'goal, with AI', like: 'run' },
  { name: 'plan', shape: 'your week, with AI', like: '' },
  { name: 'check-in', shape: 'on your goals, with AI', like: '' },
] as const;

type Command = (typeof COMMANDS)[number];
type CommandName = Command['name'];

/** The ones that lead to the person's AI app. */
type AiCommand = AiAsk['kind'];
const AI_COMMANDS: readonly string[] = [
  'setup',
  'refine',
  'plan',
  'check-in',
] satisfies AiCommand[];
const isAi = (name: string): name is AiCommand => AI_COMMANDS.includes(name);

/** What was chosen from the suggestions, to tell two of the same name apart. */
export interface Picked {
  goalId?: string;
  stepId?: string;
}

export interface CommandContext {
  goals: readonly Goal[];
  now: Date;
  /** The goal whose card is open: the one meant when none is typed. */
  openId: string | null;
  picked: Picked;
  /** Whether an AI app can reach the goals at all. */
  ai?: boolean;
}

export interface Suggestion {
  key: string;
  label: string;
  detail: string;
  /** The goal it is, or belongs to. */
  goal?: Goal;
  /** The whole command once it is chosen, and where typing goes on. */
  value: string;
  cursor: number;
  picked: Picked;
}

/** What Enter would do. */
export interface Plan {
  preview: string;
  /** Said once it is done. */
  done: string;
  danger?: boolean;
  /** Asks the person's AI app instead of changing something here. */
  ask?: AiAsk;
  /** What it finishes, to celebrate. */
  finishes?: { what: 'step' | 'goal'; tint: TintName };
  run(goals: readonly Goal[], now: Date): Goal[];
}

/** What a typed command means so far. */
export interface Reading {
  /** Missing until there is exactly one thing it can mean. */
  plan?: Plan;
  /** What is still needed, or what is wrong. */
  message?: string;
  wrong?: boolean;
  suggestions: Suggestion[];
}

const MAX_SUGGESTIONS = 6;
const NO_DAY = /(?:^|\s+)(?:none|never|no day)$/i;

interface Parts {
  name: CommandName;
  /** What comes before the @. */
  what: string;
  /** What comes after it, or null without one. */
  at: string | null;
}

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');
const same = (a: string, b: string) =>
  tidy(a).toLowerCase() === tidy(b).toLowerCase();
/** Quotes around a name are fine, and not part of it. */
const unquote = (text: string) =>
  tidy(tidy(text).replace(/^["“]([^"”]*)["”]/, '$1'));

const ask = (message: string, suggestions: Suggestion[] = []): Reading => ({
  message,
  suggestions,
});
const refuse = (message: string): Reading => ({
  message,
  wrong: true,
  suggestions: [],
});

function write({ name, what, at }: Parts): string {
  const start = `/${name} ${what}`;
  return at === null ? start : `${start.trimEnd()} @ ${at}`;
}

/** Reads a command as it is typed. */
export function readCommand(input: string, context: CommandContext): Reading {
  const typed = input.trimStart().replace(/^\//, '').trimStart();
  const commands = COMMANDS.filter(({ name }) => context.ai || !isAi(name));
  const command = commands.find(({ name }) => startOf(name).test(typed));
  if (!command) return suggestCommands(typed, commands);
  if (isAi(command.name) && command.name !== 'refine') {
    return askPlan(typed.replace(startOf(command.name), ''), command.name);
  }

  const rest = typed.replace(startOf(command.name), '');
  if (!rest.trim()) {
    const like = `Like: /${command.name} ${command.like}`;
    return {
      ...read({ name: command.name, what: '', at: null }, context),
      message: like,
      wrong: false,
    };
  }
  // A new goal has no goal to go to, so an @ in it is only text.
  const split =
    command.name === 'add goal' ? null : /^(.*\s|)@(.*)$/.exec(rest);
  return read(
    {
      name: command.name,
      what: unquote(split ? (split[1] ?? '') : rest),
      at: split ? unquote(split[2] ?? '') : null,
    },
    context,
  );
}

function startOf(name: string): RegExp {
  // The ones that need nothing more are ready without a space.
  const end = isAi(name) && name !== 'refine' ? '(?:\\s+|$)' : '\\s+';
  return new RegExp(`^${name.replace(' ', '\\s+')}${end}`, 'i');
}

const ASKS = {
  setup: 'set up your goals',
  plan: 'plan your week',
  'check-in': 'check in on your goals',
};

const asking = (ask: AiAsk, what: string): Plan => ({
  preview: `Open your AI to ${what}`,
  done: 'Opened your AI',
  ask,
  run: (goals) => [...goals],
});

function askPlan(rest: string, kind: keyof typeof ASKS): Reading {
  return rest.trim()
    ? refuse(`/${kind} needs nothing after it.`)
    : { plan: asking({ kind }, ASKS[kind]), suggestions: [] };
}

function suggestCommands(typed: string, commands: readonly Command[]): Reading {
  const start = tidy(typed).toLowerCase();
  const suggest = (command: Command, rest = ''): Suggestion => {
    const value = `/${command.name} ${rest}`;
    return {
      key: command.name,
      label: `/${command.name}`,
      detail: command.shape,
      value,
      cursor: value.length,
      picked: {},
    };
  };
  const matches = commands.filter(({ name }) => name.startsWith(start));
  if (matches.length > 0) {
    return { suggestions: matches.map((command) => suggest(command)) };
  }
  // "/add run a marathon" keeps its words while it asks what they are.
  const add = /^add\s+(.*)$/i.exec(typed);
  if (add) {
    return ask(
      'What is it?',
      COMMANDS.filter(({ name }) => name.startsWith('add ')).map((command) =>
        suggest(command, add[1]),
      ),
    );
  }
  return refuse(`There is no /${start.split(' ')[0]} command.`);
}

function read(parts: Parts, context: CommandContext): Reading {
  const { name, what, at } = parts;
  switch (name) {
    case 'add goal':
      return addGoal(what, context);
    case 'done':
    case 'focus':
    case 'delete':
      return at !== null && !what
        ? withGoal(parts, context, (goal) => goalPlan(name, goal))
        : withStep(parts, what, context, (goal, step) =>
            stepPlan(name, goal, step),
          );
    case 'due':
      return due(parts, context);
    case 'setup':
    case 'plan':
    case 'check-in':
      return askPlan(what, name);
    case 'refine':
      // Only a goal can be refined, so its name needs no @.
      return withGoal(
        what && at === null ? { ...parts, what: '', at: what } : parts,
        context,
        (goal) =>
          asking({ kind: 'refine', goal: goal.text }, `refine "${goal.text}"`),
      );
    default:
      return withGoal(parts, context, (goal) =>
        what ? goalTextPlan(name, goal, what, context.now) : null,
      );
  }
}

function addGoal(what: string, { now }: CommandContext): Reading {
  const { text, phrase } = parseStep(what, now);
  const valid = validateGoalText(text);
  if (!valid.ok) {
    const message = goalTextError(valid.reason);
    return valid.reason === 'empty' ? ask(message) : refuse(message);
  }
  const deadline = phrase ? parseDeadline(phrase, now) : null;
  const day = deadline ? ` · by ${shortDeadline(deadline, now)}` : '';
  return {
    plan: {
      preview: `New goal "${valid.text}"${day}`,
      done: `Added "${valid.text}"${day}`,
      run: (goals, at) => [
        ...goals,
        createGoal(
          valid.text,
          whenFromParsed(deadline),
          goals,
          at,
          newGoalId(),
        ),
      ],
    },
    suggestions: [],
  };
}

/** Changes a goal as it is by then, or nothing if it is gone. */
function edit(id: string, change: (goal: Goal) => GoalDetails): Plan['run'] {
  return (goals) => {
    const goal = goals.find((entry) => entry.id === id);
    return goal ? updateGoal(goals, id, change(goal)) : [...goals];
  };
}

function goalPlan(
  name: 'done' | 'focus' | 'delete',
  goal: Goal,
): Plan | string {
  switch (name) {
    case 'done':
      return {
        preview: `Mark the goal "${goal.text}" as done`,
        done: `"${goal.text}" is done`,
        finishes: { what: 'goal', tint: goal.tint },
        run: (goals, now) => finishGoal(goals, goal.id, now),
      };
    case 'focus':
      if (goal.pinned) return `"${goal.text}" is already the focus.`;
      return {
        preview: `Focus the goal "${goal.text}"`,
        done: `Focused "${goal.text}"`,
        run: (goals) => setFocus(goals, goal.id, true),
      };
    case 'delete':
      return {
        preview: `Delete the goal "${goal.text}" and its steps`,
        done: `Deleted "${goal.text}"`,
        danger: true,
        run: (goals) => deleteGoal(goals, goal.id),
      };
  }
}

function stepPlan(
  name: 'done' | 'focus' | 'delete',
  goal: Goal,
  step: Step,
): Plan | string {
  const where = `"${step.text}" · ${goal.text}`;
  switch (name) {
    case 'done':
      return {
        preview: `Finish ${where}`,
        done: `Finished ${where}`,
        finishes: { what: 'step', tint: goal.tint },
        run: edit(goal.id, (latest) =>
          latest.steps?.some((entry) => entry.id === step.id)
            ? edits.finishStep(latest, step, newGoalId())
            : {},
        ),
      };
    case 'focus':
      if (step.focus) return `"${step.text}" is already the focus.`;
      return {
        preview: `Focus ${where}`,
        done: `Focused ${where}`,
        run: (goals, now) => setFocusStep(goals, step.id, now),
      };
    case 'delete':
      return {
        preview: `Delete the step ${where}`,
        done: `Deleted ${where}`,
        danger: true,
        run: edit(goal.id, (latest) => edits.removeStep(latest, step.id)),
      };
  }
}

type TextCommand = Exclude<
  CommandName,
  'add goal' | 'done' | 'focus' | 'delete' | 'due' | AiCommand
>;

/** The commands that give a goal some words. */
function goalTextPlan(
  name: TextCommand,
  goal: Goal,
  what: string,
  now: Date,
): Plan | string {
  switch (name) {
    case 'add step': {
      const { text, due: day } = parseStep(what, now);
      const when = day ? ` · ${dayWord(day, now)}` : '';
      return {
        preview: `Add "${text}" to ${goal.text}${when}`,
        done: `Added "${text}" to ${goal.text}${when}`,
        run: edit(goal.id, (latest) => edits.addStep(latest, text, null, day)),
      };
    }
    case 'add milestone':
      return {
        preview: `Add the milestone "${what}" to ${goal.text}`,
        done: `Added the milestone "${what}" to ${goal.text}`,
        run: edit(goal.id, (latest) => edits.addMilestone(latest, what)),
      };
    case 'add note':
      return {
        preview: `Add to the notes of ${goal.text}: "${what}"`,
        done: `Added to the notes of ${goal.text}`,
        run: edit(goal.id, ({ notes }) => ({
          notes: notes?.trim() ? `${notes.trimEnd()}\n${what}` : what,
        })),
      };
    case 'add why':
      return {
        preview: `${goal.why ? 'Change' : 'Add'} why ${goal.text} matters: "${what}"`,
        done: `Saved why ${goal.text} matters`,
        run: edit(goal.id, () => ({ why: what })),
      };
    case 'log': {
      const [, text = what, day] =
        /^(.+)\s+(today|yesterday)$/i.exec(what) ?? [];
      const yesterday = day?.toLowerCase() === 'yesterday';
      const when = yesterday ? ' · Yesterday' : '';
      return {
        preview: `Log "${text}" as done in ${goal.text}${when}`,
        done: `Logged "${text}" in ${goal.text}${when}`,
        run: (goals, at) => {
          const date = new Date(at.getTime());
          if (yesterday) date.setDate(date.getDate() - 1);
          return edit(goal.id, (latest) =>
            edits.addEntry(latest, text, '', dayKey(date)),
          )(goals, at);
        },
      };
    }
    case 'rename': {
      const valid = validateGoalText(what);
      if (!valid.ok) return goalTextError(valid.reason);
      return {
        preview: `Rename ${goal.text} to "${valid.text}"`,
        done: `Renamed ${goal.text} to "${valid.text}"`,
        run: (goals) => renameGoal(goals, goal.id, valid.text),
      };
    }
  }
}

const WHEN = 'When? Like fri, in 2 weeks, june 3 or none.';

function due(parts: Parts, context: CommandContext): Reading {
  const { what, at } = parts;
  const { now } = context;
  const cleared = NO_DAY.test(what);
  // Only a day: it is for the goal itself.
  const only = cleared ? null : parseDeadline(what, now);
  const text = cleared ? what.replace(NO_DAY, '') : what;
  if (only || !text) {
    if (!what && at === null) return withStep(parts, '', context, () => null);
    return withGoal(parts, context, (goal) => {
      if (!what) return WHEN;
      const day = only ? shortDeadline(only, now) : null;
      return {
        preview: day
          ? `Set the deadline of ${goal.text} to ${day}`
          : `Take the deadline off ${goal.text}`,
        done: day
          ? `${goal.text} is due ${day}`
          : `${goal.text} has no deadline`,
        run: edit(goal.id, () => ({
          deadlineEarliest: undefined,
          ...whenFromParsed(only),
        })),
      };
    });
  }
  const step = cleared ? { text, due: null } : parseStep(text, now);
  if (!cleared && !step.due) {
    return withStep(parts, step.text, context, () => WHEN);
  }
  const day = step.due ? dayWord(step.due, now) : null;
  return withStep(parts, step.text, context, (goal, { id, text: name }) => ({
    preview: `Move "${name}" to ${day ?? 'later'} · ${goal.text}`,
    done: `Moved "${name}" to ${day ?? 'later'} · ${goal.text}`,
    run: edit(goal.id, (latest) => edits.setDue(latest, id, step.due)),
  }));
}

/** A plan, or what is still missing. A finished suggestion is left out. */
function answer(
  plan: Plan | string | null,
  suggestions: Suggestion[] = [],
): Reading {
  if (plan === null) return { suggestions };
  return typeof plan === 'string'
    ? { message: plan, suggestions }
    : { plan, suggestions };
}

/** Open goals, the one with its card open first, then by priority. */
function goalsInOrder({ goals, now, openId }: CommandContext): Goal[] {
  const ranked = rankByPriority(openGoals(goals), now);
  const open = ranked.filter((goal) => goal.id === openId);
  return [...open, ...ranked.filter((goal) => goal.id !== openId)];
}

/** The ones named exactly so, or else the ones with all the words. */
function named<T extends { text: string }>(list: readonly T[], name: string) {
  const exact = list.filter((entry) => same(entry.text, name));
  if (exact.length > 0) return exact;
  return list.filter((entry) => matchesQuery(entry, name));
}

function withGoal(
  parts: Parts,
  context: CommandContext,
  plan: (goal: Goal) => Plan | string | null,
): Reading {
  const { at } = parts;
  const { picked, now } = context;
  const goals = goalsInOrder(context);
  if (goals.length === 0) return refuse('Add a goal first.');
  const suggest = (list: readonly Goal[]) =>
    list.slice(0, MAX_SUGGESTIONS).map((goal): Suggestion => {
      const value = write({ ...parts, at: goal.text });
      return {
        key: goal.id,
        label: goal.text,
        detail: goal.deadline ? shortDate(new Date(goal.deadline), now) : '',
        goal,
        value,
        cursor: value.length,
        picked: { ...picked, goalId: goal.id },
      };
    });

  if (at === null) {
    const open = goals.find((goal) => goal.id === context.openId);
    if (open) return answer(plan(open));
    // The words come first; the goal is asked for once there are some.
    return parts.what
      ? ask('Which goal?', suggest(goals))
      : { suggestions: [] };
  }
  if (!at) return ask('Which goal?', suggest(goals));
  const matches = named(goals, at);
  const chosen = matches.find(
    (goal) => goal.id === picked.goalId && same(goal.text, at),
  );
  const goal = chosen ?? (matches.length === 1 ? matches[0] : undefined);
  if (goal)
    return answer(plan(goal), same(goal.text, at) ? [] : suggest([goal]));
  return matches.length > 0
    ? ask('Which goal?', suggest(matches))
    : refuse(`No goal matches "${at}".`);
}

/** Finds the one open step meant by `name`, in the goal after the @ if any. */
function withStep(
  parts: Parts,
  name: string,
  context: CommandContext,
  plan: (goal: Goal, step: Step) => Plan | string | null,
): Reading {
  if (parts.at !== null) {
    let steps: Reading | null = null;
    const goalReading = withGoal(parts, context, (goal) => {
      steps = pickStep(parts, name, context, [goal], plan);
      return null;
    });
    return steps ?? goalReading;
  }
  const goals = goalsInOrder(context);
  // Steps of the open goal come before any others with the same words.
  const open = goals.filter((goal) => goal.id === context.openId);
  if (open.some((goal) => named(openSteps(goal), name).length > 0)) {
    return pickStep(parts, name, context, open, plan);
  }
  return pickStep(parts, name, context, goals, plan);
}

function pickStep(
  parts: Parts,
  name: string,
  { picked }: CommandContext,
  goals: readonly Goal[],
  plan: (goal: Goal, step: Step) => Plan | string | null,
): Reading {
  const all = goals.flatMap((goal) =>
    openSteps(goal).map((step) => ({ text: step.text, goal, step })),
  );
  const suggest = (list: typeof all) =>
    list.slice(0, MAX_SUGGESTIONS).map(({ goal, step }): Suggestion => {
      // Words after the step's name, like its day, stay.
      const day = parts.what.slice(name.length).trim();
      const what = `${step.text} ${day}`;
      // A missing day is typed next, before the @ and clear of it.
      const start = `/${parts.name} ${what}`;
      const asksDay = parts.name === 'due' && !day;
      const value =
        asksDay && parts.at !== null
          ? `${start} @ ${parts.at}`
          : write({ ...parts, what });
      return {
        key: step.id,
        label: step.text,
        detail: goal.text,
        goal,
        value,
        cursor: asksDay ? start.length : value.length,
        picked: { ...picked, stepId: step.id },
      };
    });
  if (!name) return ask('Which step? Type @ for a whole goal.', suggest(all));
  const matches = named(all, name);
  const chosen = matches.find(
    ({ step }) => step.id === picked.stepId && same(step.text, name),
  );
  const found = chosen ?? (matches.length === 1 ? matches[0] : undefined);
  if (found) {
    return answer(
      plan(found.goal, found.step),
      same(found.text, name) ? [] : suggest([found]),
    );
  }
  return matches.length > 0
    ? ask('Which step?', suggest(matches))
    : refuse(`No open step matches "${name}".`);
}

/** Puts back every goal a command changed, added or deleted. */
export function takeBack(
  goals: readonly Goal[],
  before: readonly Goal[],
  after: readonly Goal[],
): Goal[] {
  const was = new Map(before.map((goal) => [goal.id, goal]));
  const became = new Map(after.map((goal) => [goal.id, goal]));
  const now = new Set(goals.map((goal) => goal.id));
  return [
    ...goals
      .filter((goal) => was.has(goal.id) || !became.has(goal.id))
      .map((goal) => {
        const old = was.get(goal.id);
        return old && became.get(goal.id) !== old ? old : goal;
      }),
    ...before.filter((goal) => !became.has(goal.id) && !now.has(goal.id)),
  ];
}
