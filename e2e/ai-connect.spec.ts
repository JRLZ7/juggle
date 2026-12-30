import { expect, type Page, test } from '@playwright/test';

/**
 * Letting an AI app in, and cutting it off, with a stand-in for the account:
 * these tests never reach a real project.
 */
interface Access {
  client_id: string;
  can_change: boolean;
  can_delete?: boolean;
  time_zone: string;
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};
const CLIENT = { id: 'c1', name: 'Claude', uri: '', logo_uri: '' };
const BACK = 'http://localhost:8081/back-in-claude';

async function account(page: Page, { redirect = 'https://claude.ai/cb' } = {}) {
  const cloud = {
    access: [] as Access[],
    connected: false,
    answers: [] as string[],
    signIn: '',
  };
  await page.route('**/auth/v1/**', (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const answer = (json: unknown, status = 200) =>
      route.fulfill({ status, headers: cors, json });
    if (request.method() === 'OPTIONS') return answer({});
    if (pathname.endsWith('/authorize')) {
      cloud.signIn = searchParams.get('redirect_to') ?? '';
      return route.fulfill({ status: 200, body: 'Google' });
    }
    if (pathname.endsWith('/oauth/authorizations/ask1/consent')) {
      const { action } = request.postDataJSON();
      cloud.answers.push(action);
      cloud.connected = action === 'approve';
      return answer({ redirect_url: `${BACK}?${action}` });
    }
    if (pathname.endsWith('/oauth/authorizations/ask1')) {
      if (cloud.connected) return answer({ redirect_url: `${BACK}?again` });
      return answer({
        authorization_id: 'ask1',
        redirect_uri: redirect,
        client: CLIENT,
        user: { id: 'u1', email: 'sam@example.com' },
        scope: 'email',
      });
    }
    if (pathname.includes('/oauth/authorizations/')) {
      return answer({ code: 404, msg: 'authorization not found' }, 404);
    }
    if (pathname.endsWith('/user/oauth/grants')) {
      if (request.method() === 'DELETE') {
        cloud.connected = false;
        return route.fulfill({ status: 204, headers: cors });
      }
      return answer(
        cloud.connected
          ? [{ client: CLIENT, scopes: ['email'], granted_at: '2026-12-27' }]
          : [],
      );
    }
    return answer({});
  });
  await page.route('**/rest/v1/goals*', (route) =>
    route.fulfill({ status: 200, headers: cors, json: [] }),
  );
  await page.route('**/rest/v1/ai_changes*', (route) =>
    route.fulfill({ status: 200, headers: cors, json: [] }),
  );
  await page.route('**/rest/v1/ai_access*', (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      const row = request.postDataJSON() as Access;
      cloud.access = [
        ...cloud.access.filter((old) => old.client_id !== row.client_id),
        // As the database does, what is not sent stays.
        {
          ...cloud.access.find((old) => old.client_id === row.client_id),
          ...row,
        },
      ];
      return route.fulfill({ status: 201, headers: cors });
    }
    if (request.method() === 'PATCH') {
      Object.assign(cloud.access[0] ?? {}, request.postDataJSON());
    }
    if (request.method() === 'DELETE') cloud.access = [];
    return route.fulfill({ status: 200, headers: cors, json: cloud.access });
  });
  await page.route(`${BACK}*`, (route) =>
    route.fulfill({ status: 200, body: 'Back in Claude' }),
  );
  await page.goto('/');
  await expect(page.getByTestId('taskboard')).toBeVisible();
  test.skip(
    !(await page.getByTestId('account-open').isVisible()),
    'Sync is not set up in .env.local',
  );
  return cloud;
}

async function signIn(page: Page) {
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
}

const ASK = '/oauth/consent?authorization_id=ask1';

test('an AI app only reads, unless the person lets it change things', async ({
  page,
}) => {
  const cloud = await account(page);
  await signIn(page);
  await page.goto(ASK);
  const card = page.getByTestId('consent-card');
  await expect(card).toContainText('Connect Claude to Juggle?');
  await expect(card).toContainText('You go back to claude.ai.');
  await expect(card).toContainText('sam@example.com');
  await page.getByTestId('consent-allow').click();
  await page.waitForURL(`${BACK}?approve`);
  expect(cloud.access).toMatchObject([{ client_id: 'c1', can_change: false }]);
  expect(cloud.access[0]?.time_zone).toBeTruthy();

  // Asked again, there is nothing left to answer.
  await page.goto(ASK);
  await page.waitForURL(`${BACK}?again`);

  // Later, in the app.
  await page.goto('/');
  await page.getByTestId('account-open').click();
  await page.getByTestId('account-ai').click();
  await expect(page.getByTestId('ai-address')).toContainText(
    '/functions/v1/mcp',
  );
  const change = page.getByRole('switch', { name: 'Let it make changes' });
  await expect(change).not.toBeChecked();
  const remove = page.getByRole('switch', { name: 'Let it delete goals' });
  await expect(remove).toHaveCount(0);
  await change.click();
  await expect(change).toBeChecked();
  expect(cloud.access[0]?.can_change).toBe(true);

  // Deleting is a choice of its own, and goes when changes do.
  await expect(remove).not.toBeChecked();
  await remove.click();
  await expect(remove).toBeChecked();
  expect(cloud.access[0]?.can_delete).toBe(true);
  await change.click();
  await expect(remove).toHaveCount(0);
  expect(cloud.access[0]).toMatchObject({
    can_change: false,
    can_delete: false,
  });
  await change.click();
  await expect(remove).not.toBeChecked();

  await page.getByTestId('ai-disconnect-c1').click();
  await expect(page.getByTestId('ai-app-c1')).toHaveCount(0);
  expect(cloud).toMatchObject({ access: [], connected: false });
});

test('changes can be allowed right away, or the app refused', async ({
  page,
}) => {
  const cloud = await account(page, { redirect: 'http://127.0.0.1:9/cb' });
  await signIn(page);
  await page.goto(ASK);
  await expect(page.getByTestId('consent-card')).toContainText(
    'an app on this device',
  );
  await page.getByTestId('consent-refuse').click();
  await page.waitForURL(`${BACK}?deny`);
  expect(cloud.access).toEqual([]);

  await page.goto(ASK);
  await page.getByRole('switch', { name: 'Let it make changes' }).click();
  await page.getByTestId('consent-allow').click();
  await page.waitForURL(`${BACK}?approve`);
  expect(cloud.access).toMatchObject([{ can_change: true }]);
  expect(cloud.answers).toEqual(['deny', 'approve']);
});

test('signing in comes back to the same request', async ({ page, baseURL }) => {
  const cloud = await account(page);
  await page.goto(ASK);
  await page.getByTestId('consent-google').click();
  await expect.poll(() => cloud.signIn).toBe(`${baseURL}${ASK}`);
});

test('says so when a request is over or broken', async ({ page }) => {
  await account(page);
  await signIn(page);
  await page.goto('/oauth/consent?authorization_id=old');
  await expect(page.getByTestId('consent-card-problem')).toContainText(
    'Start again from your AI app',
  );
  await page.getByTestId('consent-home').click();
  await expect(page.getByTestId('taskboard')).toBeVisible();
  await page.goto('/oauth/consent');
  await expect(page.getByTestId('consent-card')).toContainText(
    'Start again from your AI app',
  );
});

test('says so when the project is not set up for AI apps', async ({ page }) => {
  await account(page);
  await signIn(page);
  await page.route('**/auth/v1/user/oauth/grants*', (route) =>
    route.fulfill({
      status: 404,
      headers: {
        ...cors,
        'access-control-expose-headers': '*',
        'x-supabase-api-version': '2024-01-01',
      },
      json: { code: 'feature_disabled', message: 'OAuth server is disabled' },
    }),
  );
  await page.goto('/');
  await page.getByTestId('account-open').click();
  await page.getByTestId('account-ai').click();
  await expect(page.getByTestId('ai-problem')).toContainText('not set up');
});

test('someone signing in can read what is kept, and come back', async ({
  page,
}) => {
  await account(page);
  await page.getByTestId('account-open').click();
  await page.getByTestId('privacy-link').click();
  await expect(page.getByTestId('privacy')).toContainText('When you sign in');
  await page.getByTestId('privacy-back').click();
  await expect(page.getByTestId('taskboard')).toBeVisible();
  // Opened on its own, there is nothing to go back to.
  await page.goto('/privacy');
  await page.getByTestId('privacy-back').click();
  await expect(page.getByTestId('taskboard')).toBeVisible();
});

test('a wrong address leads back to the goals', async ({ page }) => {
  await page.goto('/nope');
  await expect(page.getByTestId('not-found')).toBeVisible();
  await page.getByTestId('not-found-home').click();
  await expect(page.getByTestId('taskboard')).toBeVisible();
});
