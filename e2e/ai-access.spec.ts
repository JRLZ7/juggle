import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { expect, test } from '@playwright/test';

import type { Goal } from '@/goals/goals';

import {
  addNote,
  addPlan,
  changeGoal,
  finishStep,
  logProgress,
  markDone,
  moveStep,
  newGoal,
} from '../server/plan';

/**
 * What a connected AI can reach, on a real database that lives only in this
 * test. An AI holds a token for the person's account, so the database has to
 * hold these lines: nothing the AI is told can be relied on for them.
 */
const SAM = '00000000-0000-0000-0000-000000000001';
const KIM = '00000000-0000-0000-0000-000000000002';
const MIGRATIONS = 'supabase/migrations';

let db: PGlite;

/** Runs as someone signed in, or as an AI app they connected. */
async function as<T = Record<string, unknown>>(
  user: string,
  client: string | null,
  sql: string,
): Promise<T[]> {
  const claims = { sub: user, ...(client && { client_id: client }) };
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(claims),
    ]);
    await tx.exec('set local role authenticated');
    return (await tx.query<T>(sql)).rows;
  });
}
const names = async (user: string, client: string | null) =>
  (
    await as<{ name: string }>(
      user,
      client,
      "select body->>'text' as name from public.goals order by id",
    )
  ).map(({ name }) => name);
const allow = (client: string, canChange: boolean) =>
  as(
    SAM,
    null,
    `insert into public.ai_access (client_id, can_change)
     values ('${client}', ${canChange})`,
  );
const goalBody = (id: string, more: Partial<Goal> = {}): Goal => ({
  id,
  text: id,
  createdAt: '2026-12-01T00:00:00.000Z',
  deadline: null,
  tint: 'teal',
  ...more,
});
const add = (user: string, client: string | null, id: string) =>
  as(
    user,
    client,
    `insert into public.goals (id, body, edited_at)
     values ('${id}', '${JSON.stringify(goalBody(id))}', now()) returning id`,
  );

test.beforeEach(async () => {
  db = new PGlite();
  // The parts of Supabase the migrations build on.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.jwt() returns jsonb language sql stable as $$
      select current_setting('request.jwt.claims', true)::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$
      select (auth.jwt() ->> 'sub')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${SAM}'), ('${KIM}');
  `);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }
  await add(SAM, null, 'guitar');
  await add(KIM, null, 'bike');
});
test.afterEach(() => db.close());

test('the person still does everything', async () => {
  await add(SAM, null, 'piano');
  await as(
    SAM,
    null,
    "update public.goals set body = null, deleted = true where id = 'guitar'",
  );
  expect(await names(SAM, null)).toEqual([null, 'piano']);
  await as(SAM, null, 'select public.delete_account()');
  expect((await db.query('select * from public.goals')).rows).toHaveLength(1);
});

test('an AI reaches nothing until the person lets it', async () => {
  expect(await names(SAM, 'claude')).toEqual([]);
  await expect(add(SAM, 'claude', 'sneaky')).rejects.toThrow(/row-level/);
  await allow('claude', false);
  expect(await names(SAM, 'claude')).toEqual(['guitar']);
  // One AI's access is not another's, and nobody else's goals show.
  expect(await names(SAM, 'chatgpt')).toEqual([]);
  expect(await names(KIM, 'claude')).toEqual([]);
});

test('an AI that may only read cannot change a thing', async () => {
  await allow('claude', false);
  await expect(add(SAM, 'claude', 'sneaky')).rejects.toThrow(/row-level/);
  const changed = await as(
    SAM,
    'claude',
    `update public.goals set body = '{"text":"changed"}' returning id`,
  );
  expect(changed).toEqual([]);
  expect(await names(SAM, null)).toEqual(['guitar']);
});

test('an AI cannot give itself more', async () => {
  await allow('claude', false);
  await as(SAM, 'claude', 'update public.ai_access set can_change = true');
  await as(SAM, 'claude', 'delete from public.ai_access');
  await expect(
    as(
      SAM,
      'claude',
      "insert into public.ai_access (client_id, can_change) values ('other', true)",
    ),
  ).rejects.toThrow(/row-level/);
  const { rows } = await db.query(
    'select client_id, can_change from public.ai_access',
  );
  expect(rows).toEqual([{ client_id: 'claude', can_change: false }]);
});

test('an AI that may only change goals never deletes one, or the account', async () => {
  await allow('claude', true);
  expect(await add(SAM, 'claude', 'piano')).toHaveLength(1);
  await as(
    SAM,
    'claude',
    `update public.goals set body = '${JSON.stringify(goalBody('guitar', { text: 'guitar!' }))}', edited_at = now()
     where id = 'guitar'`,
  );
  expect(await names(SAM, null)).toEqual(['guitar!', 'piano']);

  await expect(
    as(SAM, 'claude', 'update public.goals set deleted = true'),
  ).rejects.toThrow(/Not a goal/);
  await expect(
    as(SAM, 'claude', 'update public.goals set body = null, deleted = true'),
  ).rejects.toThrow(/row-level/);
  await expect(as(SAM, 'claude', 'delete from public.goals')).rejects.toThrow(
    /permission denied/,
  );
  await expect(
    as(SAM, 'claude', 'select public.delete_account()'),
  ).rejects.toThrow(/Only the person/);
  expect(await names(SAM, null)).toEqual(['guitar!', 'piano']);
});

test('disconnecting cuts an AI off at once', async () => {
  await allow('claude', true);
  await as(
    SAM,
    null,
    "delete from public.ai_access where client_id = 'claude'",
  );
  expect(await names(SAM, 'claude')).toEqual([]);
  await expect(add(SAM, 'claude', 'late')).rejects.toThrow(/row-level/);
});

/** A goal with something in every place an AI could take it from. */
const FULL = goalBody('guitar', {
  why: 'For the campfire',
  notes: 'Strings: light ',
  pinned: true,
  deadline: '2027-02-01T07:59:00.000Z',
  deadlineEarliest: '2027-01-20T07:59:00.000Z',
  milestones: [{ id: 'm1', title: 'Chords', order: 0 }],
  steps: [
    {
      id: 's1',
      text: 'Learn G',
      createdAt: '2026-12-01T00:00:00.000Z',
      order: 0,
      milestoneId: 'm1',
      due: '2026-12-02T07:59:00.000Z',
      focus: true,
      note: 'Went badly',
      resources: [{ id: 'r1', url: 'https://example.com/g' }],
    },
  ],
  history: [{ id: 'h1', text: 'Buy a guitar', doneAt: '2026-12-01T00:00:00Z' }],
});
const save = (client: string | null, body: unknown, id = 'guitar') =>
  as<{ body: unknown }>(
    SAM,
    client,
    `update public.goals set id = '${id}', edited_at = now(),
     body = $json$${JSON.stringify(body)}$json$ returning body`,
  );

test('everything an AI is offered still goes through', async () => {
  await allow('claude', true);
  await save(null, FULL);
  const LA = 'America/Los_Angeles';
  let goal = FULL;
  const edits: ((goal: Goal) => Goal)[] = [
    (g) =>
      addPlan(
        g,
        {
          steps: [{ text: 'Tune it', day: '2027-01-02' }],
          milestones: [{ title: 'chords', steps: [{ text: 'Learn D' }] }],
        },
        LA,
      ),
    (g) => addNote(g, 'Pick: medium'),
    (g) => logProgress(g, { text: 'Played a song', day: '2026-12-20' }, LA),
    (g) => moveStep(g, 's1', '2027-01-03', LA),
    (g) => moveStep(g, 's1', null, LA),
    (g) => finishStep(g, 's1', 'Went well'),
    (g) => changeGoal(g, { name: 'Play', why: 'Fun', deadline: null }, LA),
    markDone,
  ];
  for (const edit of edits) {
    goal = JSON.parse(JSON.stringify(edit(goal)));
    expect((await save('claude', goal))[0]?.body).toEqual(goal);
  }
  const made = newGoal({ name: 'Sing', steps: [{ text: 'Hum' }] }, [], LA);
  await as(
    SAM,
    'claude',
    `insert into public.goals (id, body, edited_at)
     values ('${made.id}', '${JSON.stringify(made)}', now())`,
  );
  expect(await names(SAM, null)).toHaveLength(2);
});

test('an AI cannot empty a goal from the inside', async () => {
  await allow('claude', true);
  await save(null, FULL);
  const { why: _why, ...noWhy } = FULL;
  const [step] = FULL.steps ?? [];
  const attacks: Record<string, unknown> = {
    empty: {},
    null: null,
    'no name': { ...FULL, text: ' ' },
    'another id': { ...FULL, id: 'other' },
    'no steps': { ...FULL, steps: [] },
    'steps gone': { ...FULL, steps: undefined },
    'steps that are not a list': { ...FULL, steps: 'none' },
    'reworded step': { ...FULL, steps: [{ ...step, text: 'Nothing' }] },
    'step without its links': { ...FULL, steps: [{ ...step, resources: [] }] },
    'no history': { ...FULL, history: [] },
    'no milestones': { ...FULL, milestones: [] },
    'other notes': { ...FULL, notes: 'Mine now' },
    'no why': noWhy,
    'empty why': { ...FULL, why: '' },
  };
  for (const [name, body] of Object.entries(attacks)) {
    await expect(save('claude', body), name).rejects.toThrow(
      /cannot remove|Not a goal/,
    );
  }
  await expect(save('claude', { ...FULL, id: 'gone' }, 'gone')).rejects.toThrow(
    /cannot remove/,
  );
  expect((await save(null, FULL))[0]?.body).toEqual(FULL);
  // The person still removes what they like.
  expect(await save(null, goalBody('guitar'))).toHaveLength(1);
});

test('an AI cannot flood the account, or reach another one', async () => {
  await allow('claude', true);
  await expect(
    as(
      SAM,
      'claude',
      `insert into public.goals (id, body, edited_at)
       select 'f' || n, jsonb_build_object('id', 'f' || n, 'text', 'x',
         'createdAt', 'x', 'tint', 'teal'), now()
       from generate_series(1, 600) n`,
    ),
  ).rejects.toThrow(/Too many/);
  await expect(
    as(SAM, 'claude', `update public.goals set user_id = '${KIM}'`),
  ).rejects.toThrow(/row-level/);
  expect(await names(KIM, null)).toEqual(['bike']);
});

interface Change {
  client_id: string;
  before: Goal | null;
  after: Goal;
}
const changes = (client: string | null = null, user = SAM) =>
  as<Change>(
    user,
    client,
    'select client_id, before, after from public.ai_changes order by id',
  );

test('what an AI changes is kept for the person to take back', async () => {
  await allow('claude', true);
  await allow('chatgpt', true);
  const start = goalBody('guitar');
  const named = (text: string) => goalBody('guitar', { text });
  // The person's own edits are not kept.
  await save(null, start);
  expect(await changes()).toEqual([]);

  // Edits in one go are one change, back to before the first.
  await save('claude', named('one'));
  await save('claude', named('two'));
  await save('claude', named('two'));
  const first = { client_id: 'claude', before: start, after: named('two') };
  expect(await changes()).toEqual([first]);

  // Another AI, an edit by the person, or a pause starts a new one.
  await save('chatgpt', named('three'));
  await save(null, named('mine'));
  await save('chatgpt', named('four'));
  await db.exec("update public.ai_changes set at = at - interval '11 minutes'");
  await save('chatgpt', named('five'));
  expect((await changes()).slice(1)).toEqual([
    { client_id: 'chatgpt', before: named('two'), after: named('three') },
    { client_id: 'chatgpt', before: named('mine'), after: named('four') },
    { client_id: 'chatgpt', before: named('four'), after: named('five') },
  ]);

  // Old ones go by themselves.
  await db.exec("update public.ai_changes set at = at - interval '31 days'");
  await add(SAM, 'claude', 'piano');
  expect(await changes()).toEqual([
    { client_id: 'claude', before: null, after: goalBody('piano') },
  ]);
});

test('an AI cannot see, clear or fake what is kept', async () => {
  await allow('claude', true);
  await save('claude', goalBody('guitar', { text: 'changed' }));
  expect(await changes('claude')).toEqual([]);
  expect(await changes(null, KIM)).toEqual([]);
  await as(SAM, 'claude', 'delete from public.ai_changes');
  await as(KIM, null, 'delete from public.ai_changes');
  for (const sql of [
    "update public.ai_changes set before = '{}'",
    `insert into public.ai_changes (user_id, client_id, goal_id, after)
     values ('${SAM}', 'claude', 'guitar', '{}')`,
    'truncate public.ai_changes',
  ]) {
    await expect(as(SAM, 'claude', sql)).rejects.toThrow(/permission denied/);
    await expect(as(SAM, null, sql)).rejects.toThrow(/permission denied/);
  }
  expect(await changes()).toHaveLength(1);
});

test('deleting a goal deletes what was kept of it', async () => {
  await allow('claude', true);
  await save('claude', goalBody('guitar', { text: 'changed' }));
  await add(SAM, 'claude', 'piano');
  await as(
    SAM,
    null,
    `update public.goals set body = null, deleted = true, edited_at = now()
     where id = 'guitar'`,
  );
  expect(await changes()).toMatchObject([{ after: { id: 'piano' } }]);
  await as(SAM, null, 'select public.delete_account()');
  expect((await db.query('select * from public.ai_changes')).rows).toEqual([]);
});

test('the app saves an undone goal and clears what was kept', async () => {
  await allow('claude', true);
  const start = goalBody('guitar');
  await save('claude', goalBody('guitar', { text: 'changed' }));
  // The way the app sends goals.
  const sent = await as(
    SAM,
    null,
    `insert into public.goals (id, body, edited_at, deleted)
     values ('guitar', '${JSON.stringify(start)}', now(), false)
     on conflict (user_id, id) do update set body = excluded.body,
       edited_at = excluded.edited_at, deleted = excluded.deleted
     returning id, edited_at`,
  );
  expect(sent).toHaveLength(1);
  expect(await names(SAM, null)).toEqual(['guitar']);
  expect(await changes()).toHaveLength(1);
  await as(SAM, null, 'delete from public.ai_changes where id in (1)');
  expect(await changes()).toEqual([]);
});

const DELETE = `update public.goals set body = null, deleted = true,
  edited_at = now() where id = 'guitar' returning id`;
const allowDeleting = (on = true) =>
  as(SAM, null, `update public.ai_access set can_delete = ${on}`);

test('an AI deletes a goal only if the person allows it', async () => {
  await allow('claude', true);
  await expect(as(SAM, 'claude', DELETE)).rejects.toThrow(/row-level/);
  // It cannot allow itself.
  await as(SAM, 'claude', 'update public.ai_access set can_delete = true');
  await expect(as(SAM, 'claude', DELETE)).rejects.toThrow(/row-level/);

  await allowDeleting();
  // Another AI is not allowed along with it.
  await allow('chatgpt', true);
  await expect(as(SAM, 'chatgpt', DELETE)).rejects.toThrow(/row-level/);
  // Without changes, there is no deleting either.
  await as(SAM, null, 'update public.ai_access set can_change = false');
  expect(await as(SAM, 'claude', DELETE)).toEqual([]);
  await as(SAM, null, 'update public.ai_access set can_change = true');

  await save(null, FULL);
  expect(await as(SAM, 'claude', DELETE)).toHaveLength(1);
  expect(await names(SAM, null)).toEqual([null]);
  expect(await names(KIM, null)).toEqual(['bike']);
  expect(await changes()).toEqual([
    { client_id: 'claude', before: FULL, after: null },
  ]);
  // It does not bring one back, or clear the copy.
  expect(
    await as(
      SAM,
      'claude',
      `update public.goals set deleted = false, body = '${JSON.stringify(FULL)}'
       returning id`,
    ),
  ).toEqual([]);
  await as(SAM, 'claude', 'delete from public.ai_changes');
  expect(await changes()).toHaveLength(1);
});

test('allowing an AI to delete goals gives it nothing else', async () => {
  await allow('claude', true);
  await allowDeleting();
  await save(null, FULL);
  for (const sql of [
    // Half deleted, under another id, or made up.
    "update public.goals set deleted = true where id = 'guitar'",
    `update public.goals set deleted = true, body = null, id = 'x'
     where id = 'guitar'`,
    `insert into public.goals (id, body, edited_at, deleted)
     values ('x', null, now(), true)`,
  ]) {
    await expect(as(SAM, 'claude', sql)).rejects.toThrow(
      /Not a goal|row-level/,
    );
  }
  await expect(save('claude', { ...FULL, steps: [] })).rejects.toThrow(
    /cannot remove/,
  );
  await expect(as(SAM, 'claude', 'delete from public.goals')).rejects.toThrow(
    /permission denied/,
  );
  await expect(
    as(SAM, 'claude', 'select public.delete_account()'),
  ).rejects.toThrow(/Only the person/);
});

test('an edit and a deletion in one go come back together', async () => {
  await allow('claude', true);
  await allowDeleting();
  const start = goalBody('guitar');
  await save('claude', goalBody('guitar', { text: 'changed' }));
  await as(SAM, 'claude', DELETE);
  expect(await changes()).toEqual([
    { client_id: 'claude', before: start, after: null },
  ]);
  // One that it added itself leaves nothing.
  await add(SAM, 'claude', 'piano');
  await as(SAM, 'claude', DELETE.replace('guitar', 'piano'));
  expect(await changes()).toHaveLength(1);
});

test('one account cannot fill the database for everyone', async () => {
  const many = (user: string, from: number, count: number, size: number) =>
    as(
      user,
      null,
      `insert into public.goals (id, body, edited_at)
       select 'g' || n, jsonb_build_object('text', (
         select string_agg(md5(n || ':' || part), '')
         from generate_series(1, ${size}) as part
       )), now() from generate_series(${from}, ${from + count - 1}) as n`,
    );
  // About 200 kB each.
  await many(SAM, 1, 40, 6000);
  await expect(many(SAM, 100, 30, 6000)).rejects.toThrow(/full/);
  // Deleting makes room, and others notice nothing.
  await as(
    SAM,
    null,
    "update public.goals set body = null, deleted = true where id like 'g_'",
  );
  await many(SAM, 200, 5, 6000);
  await many(KIM, 1, 5, 6000);
  await expect(many(KIM, 1000, 5000, 1)).rejects.toThrow(/full/);
});

test('only the newest changes by an AI are kept', async () => {
  await allow('claude', true);
  for (let n = 0; n < 105; n++) await add(SAM, 'claude', `ai${n}`);
  const kept = await as<{ goal_id: string }>(
    SAM,
    null,
    'select goal_id from public.ai_changes order by id',
  );
  expect(kept).toHaveLength(100);
  expect(kept[0]?.goal_id).toBe('ai5');
});
