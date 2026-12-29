import { expect, type Page, test } from '@playwright/test';

import type { Goal } from '@/goals/goals';

/**
 * Taking back what an AI did, with a stand-in for the account: these tests
 * never reach a real project.
 */
interface Row {
  id: string;
  body: Goal | null;
  edited_at: string;
  deleted: boolean;
}
interface Change {
  id: number;
  client_id: string;
  before: Goal | null;
  after: Goal | null;
  at: string;
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};
const goal = (id: string, text: string, more: Partial<Goal> = {}): Goal => ({
  id,
  text,
  createdAt: '2026-12-01T00:00:00.000Z',
  deadline: null,
  tint: 'teal',
  ...more,
});

async function signedIn(page: Page, start: Goal[]) {
  const rows = new Map<string, Row>();
  const changes: Change[] = [];
  const save = (body: Goal) =>
    rows.set(body.id, {
      id: body.id,
      body,
      edited_at: new Date().toISOString(),
      deleted: false,
    });
  start.forEach(save);
  await page.route('**/auth/v1/**', (route) =>
    route.fulfill({
      status: 200,
      headers: cors,
      json: route.request().url().includes('/grants')
        ? [{ client: { id: 'c1', name: 'Claude' }, scopes: [] }]
        : {},
    }),
  );
  await page.route('**/rest/v1/ai_access*', (route) =>
    route.fulfill({
      status: 200,
      headers: cors,
      json: [{ client_id: 'c1', can_change: true }],
    }),
  );
  await page.route('**/rest/v1/ai_changes*', (route) => {
    const request = route.request();
    if (request.method() === 'DELETE') {
      const ids = new URL(request.url()).searchParams.get('id') ?? '';
      const gone = (ids.match(/\d+/g) ?? []).map(Number);
      changes.splice(
        0,
        changes.length,
        ...changes.filter(({ id }) => !gone.includes(id)),
      );
      return route.fulfill({ status: 204, headers: cors });
    }
    return route.fulfill({
      status: 200,
      headers: cors,
      json: [...changes].reverse(),
    });
  });
  await page.route('**/rest/v1/goals*', (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      const sent = request.postDataJSON() as Row[];
      for (const row of sent) rows.set(row.id, row);
      return route.fulfill({ status: 201, headers: cors, json: sent });
    }
    return route.fulfill({
      status: 200,
      headers: cors,
      json: [...rows.values()],
    });
  });
  await page.goto('/');
  await expect(page.getByTestId('taskboard')).toBeVisible();
  test.skip(
    !(await page.getByTestId('account-open').isVisible()),
    'Sync is not set up in .env.local',
  );
  await page.evaluate(() => {
    const user = { id: 'u1', email: 'sam@example.com', aud: 'authenticated' };
    window.localStorage.setItem(
      'juggle.auth.v1',
      JSON.stringify({
        access_token: 'token',
        refresh_token: 'refresh',
        token_type: 'bearer',
        expires_in: 86_400,
        expires_at: Math.floor(Date.now() / 1000) + 86_400,
        user,
      }),
    );
  });
  await page.reload();
  await expect(page.getByTestId('account-open')).toHaveText(/Synced/);
  return {
    rows,
    changes,
    /** An AI saves a goal, and the app looks for changes again. */
    async ai(...bodies: Goal[]) {
      this.save(...bodies);
      await page.reload();
    },
    /** The same, while the app stays open. */
    save(...bodies: Goal[]) {
      for (const after of bodies) {
        changes.push({
          id: changes.length + 1,
          client_id: 'c1',
          before: rows.get(after.id)?.body ?? null,
          after,
          at: new Date().toISOString(),
        });
        save(after);
      }
    },
  };
}

const bubble = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

async function openChanges(page: Page) {
  await page.getByTestId('account-open').click();
  await page.getByTestId('account-ai').click();
  await page.getByTestId('ai-changes').click();
}

test('says what an AI did, and takes it back', async ({ page }) => {
  const cloud = await signedIn(page, [goal('g1', 'Learn guitar')]);
  await expect(page.getByTestId('home-toast')).toHaveCount(0);
  await cloud.ai(goal('g1', 'Play guitar'));
  await expect(page.getByTestId('home-toast')).toContainText(
    'AI changed "Play guitar"',
  );
  await page.getByTestId('home-undo').click();
  await expect(bubble(page, 'Learn guitar')).toBeVisible();
  await expect
    .poll(() => cloud.rows.get('g1')?.body?.text)
    .toBe('Learn guitar');
  await expect.poll(() => cloud.changes).toEqual([]);
});

test('takes back a change that comes in while the app is open', async ({
  page,
}) => {
  const cloud = await signedIn(page, [goal('g1', 'Learn guitar')]);
  await expect(bubble(page, 'Learn guitar')).toBeVisible();
  cloud.save(goal('g1', 'Play guitar'));
  // Coming back to the app looks for changes.
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  );
  await expect(page.getByTestId('home-toast')).toContainText(
    'AI changed "Play guitar"',
  );
  await page.getByTestId('home-undo').click();
  await expect(bubble(page, 'Learn guitar')).toBeVisible();
  await expect
    .poll(() => cloud.rows.get('g1')?.body?.text)
    .toBe('Learn guitar');
  await expect.poll(() => cloud.changes).toEqual([]);
  await page.reload();
  await expect(bubble(page, 'Learn guitar')).toBeVisible();
});

test('brings back a goal an AI deleted', async ({ page }) => {
  const cloud = await signedIn(page, [
    goal('g1', 'Learn guitar', { notes: 'Strings: light' }),
    goal('g2', 'Run 5k'),
  ]);
  const delete1 = async () => {
    cloud.changes.push({
      id: 1,
      client_id: 'c1',
      before: cloud.rows.get('g1')?.body ?? null,
      after: null,
      at: new Date().toISOString(),
    });
    cloud.rows.set('g1', {
      id: 'g1',
      body: null,
      edited_at: new Date().toISOString(),
      deleted: true,
    });
    await page.reload();
    await expect(page.getByTestId('home-toast')).toContainText(
      'AI deleted "Learn guitar"',
    );
    await expect(bubble(page, 'Learn guitar')).toHaveCount(0);
  };
  const back = async () => {
    await expect(bubble(page, 'Learn guitar')).toHaveCount(1);
    await expect
      .poll(() => cloud.rows.get('g1'))
      .toMatchObject({ deleted: false, body: { notes: 'Strings: light' } });
    await expect.poll(() => cloud.changes).toEqual([]);
  };
  await delete1();
  await page.getByTestId('home-undo').click();
  await back();

  // Later, from the list.
  await delete1();
  await openChanges(page);
  await expect(page.getByTestId('ai-change-row-1')).toContainText('Deleted');
  await page.getByTestId('ai-undo-1').click();
  await back();
});

test('goals an AI added go together', async ({ page }) => {
  const cloud = await signedIn(page, [goal('g1', 'Learn guitar')]);
  await cloud.ai(goal('g2', 'Run 5k'), goal('g3', 'Read more'));
  await expect(page.getByTestId('home-toast')).toContainText(
    'AI added 2 goals',
  );
  await page.getByTestId('home-undo').click();
  await expect(bubble(page, 'Run 5k')).toHaveCount(0);
  await expect(bubble(page, 'Read more')).toHaveCount(0);
  await expect(bubble(page, 'Learn guitar')).toBeVisible();
  await expect.poll(() => cloud.rows.get('g3')?.deleted).toBe(true);
});

test('undoes a change later, and keeps what was done since', async ({
  page,
}) => {
  const cloud = await signedIn(page, [goal('g1', 'Learn guitar')]);
  await cloud.ai(
    goal('g1', 'Play guitar', { why: 'Fun' }),
    goal('g2', 'Run 5k'),
  );
  await expect(bubble(page, 'Play guitar')).toBeVisible();
  // The person renames both.
  for (const [from, to] of [
    ['Play guitar', 'Guitar'],
    ['Run 5k', 'Run 10k'],
  ] as const) {
    await bubble(page, from).click({ button: 'right' });
    await page.getByTestId('goal-menu-rename').click();
    await page.getByTestId('rename-input').fill(to);
    await page.getByTestId('rename-save').click();
    await expect(bubble(page, to)).toBeVisible();
  }

  await openChanges(page);
  const first = page.getByTestId('ai-change-row-1');
  await expect(first).toContainText('Renamed from "Learn guitar", new why');
  await expect(first).toContainText('Claude · Just now');
  // Undoing this one would delete a goal in use.
  const second = page.getByTestId('ai-change-row-2');
  await expect(second).toContainText('Run 10k');
  await expect(second).toContainText('Edited since');
  await expect(page.getByTestId('ai-undo-2')).toHaveCount(0);
  await page.getByTestId('ai-undo-1').click();
  await expect(first).toHaveCount(0);
  const saved = () => cloud.rows.get('g1')?.body;
  await expect.poll(() => saved()?.why).toBeUndefined();
  expect(saved()?.text).toBe('Guitar');
});

test('nothing changes when it cannot reach the account', async ({
  page,
  context,
}) => {
  const cloud = await signedIn(page, [goal('g1', 'Learn guitar')]);
  await cloud.ai(goal('g1', 'Play guitar'));
  await openChanges(page);
  await page.route('**/rest/v1/goals*', (route) => route.abort());
  await page.getByTestId('ai-undo-1').click();
  await expect(page.getByTestId('ai-undo-problem')).toContainText(
    'Could not undo',
  );
  await expect(bubble(page, 'Play guitar')).toHaveCount(1);
  await context.close();
});
