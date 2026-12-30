import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { expect, test } from '@playwright/test';

/**
 * The built service, used the way an AI app uses it. A stand-in answers for
 * the database, whose own rules are tested in ai-access.spec.ts.
 */
interface Row {
  id: string;
  body: Record<string, unknown>;
  edited_at: string;
  deleted: boolean;
}

test.describe.configure({ mode: 'serial' });

let handler: (request: Request) => Promise<Response>;
let database: Server;
let token: string;
let rows: Row[];
let access: {
  can_change: boolean;
  can_delete?: boolean;
  time_zone: string;
}[];
/** Runs just before a save, as the app on a phone might. */
let beforeSave: (() => void) | null;

const base64 = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

test.beforeAll(async () => {
  execFileSync('pnpm', ['-s', 'build:server'], { stdio: 'pipe' });

  database = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const url = new URL(request.url ?? '/', 'http://database');
    const is = (key: string) => url.searchParams.get(key)?.slice(3);
    let answer: unknown = access;
    if (url.pathname.endsWith('/goals')) {
      if (request.method === 'POST') {
        rows.push({ deleted: false, ...JSON.parse(text) });
        answer = null;
      } else {
        if (request.method === 'PATCH') {
          beforeSave?.();
          beforeSave = null;
        }
        const found = rows.filter(
          (row) =>
            !row.deleted &&
            (!is('id') || row.id === is('id')) &&
            (!is('edited_at') || row.edited_at === is('edited_at')),
        );
        if (request.method === 'PATCH') {
          for (const row of found) Object.assign(row, JSON.parse(text));
        }
        answer = found;
      }
    }
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(answer));
  });
  await new Promise<void>((done) => database.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${(database.address() as AddressInfo).port}`;

  const keys = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );
  const jwk = await crypto.subtle.exportKey('jwk', keys.publicKey);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${base64({ alg: 'ES256', kid: 'k1', typ: 'JWT' })}.${base64(
    {
      sub: '00000000-0000-0000-0000-000000000001',
      role: 'authenticated',
      aud: 'authenticated',
      client_id: 'claude',
      iss: `${url}/auth/v1`,
      iat: now,
      exp: now + 600,
    },
  )}`;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    keys.privateKey,
    new TextEncoder().encode(unsigned),
  );
  token = `${unsigned}.${Buffer.from(signature).toString('base64url')}`;

  Object.assign(process.env, {
    SUPABASE_URL: url,
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: 'sb_publishable_x' }),
    SUPABASE_JWKS: JSON.stringify({
      keys: [{ ...jwk, kid: 'k1', alg: 'ES256', use: 'sig' }],
    }),
  });
  Object.assign(globalThis, {
    Deno: {
      env: { get: (name: string) => process.env[name] },
      serve(next: typeof handler) {
        handler = next;
      },
    },
  });
  await import(pathToFileURL(resolve('supabase/functions/mcp/index.js')).href);
});
test.afterAll(() => {
  database.close();
});
test.beforeEach(() => {
  access = [{ can_change: true, time_zone: 'America/Los_Angeles' }];
  beforeSave = null;
  rows = [
    {
      id: 'guitar',
      edited_at: '2027-01-01T00:00:00.123456+00:00',
      deleted: false,
      body: {
        id: 'guitar',
        text: 'Learn guitar',
        createdAt: '2026-12-01T00:00:00.000Z',
        deadline: null,
        tint: 'teal',
        steps: [
          {
            id: 's1',
            text: 'Tune it',
            createdAt: '2026-12-01T00:00:00.000Z',
            order: 0,
          },
        ],
      },
    },
  ];
});

const MCP = 'https://project.supabase.co/functions/v1/mcp';

async function connect(): Promise<Client> {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP), {
      fetch: (url, init) => handler(new Request(url, init)),
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}
/** What a tool says, as it was sent. */
async function call(client: Client, name: string, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  const [part] = result.content as { text: string }[];
  return { failed: Boolean(result.isError), text: part?.text ?? '' };
}

test('sends an app that is not signed in to sign in', async () => {
  const response = await handler(
    new Request(MCP, { method: 'POST', body: '{}' }),
  );
  expect(response.status).toBe(401);
  const challenge = response.headers.get('www-authenticate') ?? '';
  const where = /resource_metadata="([^"]+)"/.exec(challenge)?.[1] ?? '';
  const about = await handler(new Request(where));
  expect(about.status).toBe(200);
  expect((await about.json()).authorization_servers[0]).toMatch(/\/auth\/v1$/);

  const forged = await handler(
    new Request(MCP, {
      method: 'POST',
      body: '{}',
      headers: { authorization: `Bearer ${token.slice(0, -8)}AAAAAAAA` },
    }),
  );
  expect(forged.status).toBe(401);
});

test('goes by the website, when that passes AI apps on', async () => {
  const before = handler;
  process.env.JUGGLE_SITE_URL = 'https://juggle.example/';
  // A copy, or the one that is running already would answer.
  const copy = test.info().outputPath('service.mjs');
  copyFileSync('supabase/functions/mcp/index.js', copy);
  await import(pathToFileURL(copy).href);
  const service = handler;
  handler = before;
  delete process.env.JUGGLE_SITE_URL;

  // Named by the website, even though the project is what answers.
  const site = 'https://juggle.example/mcp';
  const refused = await service(new Request(MCP, { method: 'POST' }));
  expect(refused.headers.get('www-authenticate')).toContain(
    `"${site}/oauth-protected-resource"`,
  );
  const about = await service(new Request(`${MCP}/oauth-protected-resource`));
  expect(await about.json()).toMatchObject({
    resource: site,
    authorization_servers: [`${process.env.SUPABASE_URL}/auth/v1`],
  });
});

test('offers what was agreed', async () => {
  const client = await connect();
  expect(client.getInstructions()).toContain('only when the person asks');
  const { tools } = await client.listTools();
  const names = tools.map(({ name }) => name);
  expect(names).toEqual([
    'start_playbook',
    'list_goals',
    'get_goal',
    'add_goal',
    'add_steps',
    'add_note',
    'log_progress',
    'finish_step',
    'move_step',
    'change_goal',
    'finish_goal',
    'delete_goal',
  ]);
  for (const { name, description, annotations } of tools) {
    const reads = ['start_playbook', 'list_goals', 'get_goal'].includes(name);
    expect(annotations?.readOnlyHint).toBe(reads);
    if (!reads) expect(description).toContain('Only when the person asked');
  }
});

test('reads goals, and adds a planned one', async () => {
  const client = await connect();
  const { text } = await call(client, 'list_goals');
  expect(JSON.parse(text)).toMatchObject({
    time_zone: 'America/Los_Angeles',
    goals: [{ id: 'guitar', name: 'Learn guitar', next_step: 'Tune it' }],
  });

  const added = await call(client, 'add_goal', {
    name: 'Run a half marathon',
    deadline: '2027-06-03',
    milestones: [{ title: 'Base', steps: [{ text: 'Run 3k' }] }],
  });
  expect(added.failed).toBe(false);
  expect(rows[1]?.body).toMatchObject({
    text: 'Run a half marathon',
    // The end of June 3 in California.
    deadline: '2027-06-04T06:59:00.000Z',
  });
});

test('starts a playbook, with what it needs to know', async () => {
  const client = await connect();
  const { prompts } = await client.listPrompts();
  const names = ['setup', 'refine', 'plan', 'check-in'];
  expect(prompts.map(({ name }) => name)).toEqual(names);
  const { tools } = await client.listTools();
  const offered = new Set(tools.map(({ name }) => name));
  for (const name of names) {
    expect(client.getInstructions()).toContain(`/${name}: `);
    const { messages } = await client.getPrompt({ name });
    expect(messages[0]?.content).toMatchObject({
      text: expect.stringContaining(`/${name} `),
    });
    const { text } = await call(client, 'start_playbook', { playbook: name });
    const { guide, ...rest } = JSON.parse(text);
    expect(rest).toMatchObject({
      can_change: true,
      today: expect.stringMatching(/^\w+day \d{4}-\d\d-\d\d$/),
      goals: [{ id: 'guitar' }],
    });
    // Every tool a guide names is there.
    for (const [tool] of guide.matchAll(
      /\b[a-z]+_(?:goals?|steps?|progress)\b/g,
    ))
      expect(offered).toContain(tool);
    expect(guide).toContain('wait for a clear yes');
  }

  // Planning a week takes the steps themselves, and what was done lately.
  const [row] = rows;
  if (row) {
    const entry = (id: string, days: number) => ({
      id,
      text: id,
      doneAt: new Date(Date.now() - days * 86_400_000).toISOString(),
    });
    row.body = { ...row.body, history: [entry('new', 3), entry('old', 30)] };
  }
  const week = await call(client, 'start_playbook', { playbook: 'plan' });
  const [goal] = JSON.parse(week.text).goals;
  expect(goal.steps[0]).toMatchObject({ text: 'Tune it', day: null });
  expect(goal.steps[0].id).toBeTruthy();
  expect(goal.history.map(({ text }: { text: string }) => text)).toEqual([
    'new',
  ]);

  access = [{ can_change: false, time_zone: 'UTC' }];
  const reading = await call(client, 'start_playbook', { playbook: 'setup' });
  expect(JSON.parse(reading.text).can_change).toBe(false);
  access = [];
  expect(
    (await call(client, 'start_playbook', { playbook: 'setup' })).text,
  ).toContain('disconnected');
});

test('builds on a change made elsewhere at the same moment', async () => {
  const client = await connect();
  beforeSave = () => {
    const [row] = rows;
    if (!row) return;
    row.edited_at = '2027-01-02T00:00:00.5+00:00';
    row.body = { ...row.body, notes: 'From my phone' };
  };
  await call(client, 'add_note', { goal_id: 'guitar', note: 'From Claude' });
  expect(rows[0]?.body.notes).toBe('From my phone\nFrom Claude');
});

test('deletes a goal only when allowed', async () => {
  const client = await connect();
  const refused = await call(client, 'delete_goal', { goal_id: 'guitar' });
  expect(refused).toMatchObject({ failed: true });
  expect(refused.text).toContain('does not let this app delete');
  expect(rows[0]).toMatchObject({ deleted: false, body: { id: 'guitar' } });

  access = [{ can_change: false, can_delete: true, time_zone: 'UTC' }];
  expect(
    (await call(client, 'delete_goal', { goal_id: 'guitar' })).text,
  ).toContain('not change them');

  access = [{ can_change: true, can_delete: true, time_zone: 'UTC' }];
  const deleted = await call(client, 'delete_goal', { goal_id: 'guitar' });
  expect(JSON.parse(deleted.text)).toEqual({
    deleted: true,
    name: 'Learn guitar',
  });
  expect(rows[0]).toMatchObject({ deleted: true, body: null });
  expect(
    (await call(client, 'delete_goal', { goal_id: 'guitar' })).text,
  ).toContain('no goal with that id');
});

test('explains itself when it may not do something', async () => {
  const client = await connect();
  access = [{ can_change: false, time_zone: 'UTC' }];
  const refused = await call(client, 'finish_goal', { goal_id: 'guitar' });
  expect(refused).toMatchObject({ failed: true });
  expect(refused.text).toContain('not change them');
  expect(rows[0]?.body.doneAt).toBeUndefined();
  expect((await call(client, 'get_goal', { goal_id: 'guitar' })).failed).toBe(
    false,
  );
  expect((await call(client, 'get_goal', { goal_id: 'nope' })).text).toContain(
    'no goal with that id',
  );

  access = [];
  expect((await call(client, 'list_goals')).text).toContain('disconnected');
});
