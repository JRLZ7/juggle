import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { expect, test } from '@playwright/test';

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
const add = (user: string, client: string | null, id: string) =>
  as(
    user,
    client,
    `insert into public.goals (id, body, edited_at)
     values ('${id}', '{"text":"${id}"}', now()) returning id`,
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

test('an AI that may change goals never deletes one, or the account', async () => {
  await allow('claude', true);
  expect(await add(SAM, 'claude', 'piano')).toHaveLength(1);
  await as(
    SAM,
    'claude',
    `update public.goals set body = '{"text":"guitar!"}', edited_at = now()
     where id = 'guitar'`,
  );
  expect(await names(SAM, null)).toEqual(['guitar!', 'piano']);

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
