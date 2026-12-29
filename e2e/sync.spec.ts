import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test';

/**
 * Two devices signed in to one account, with a stand-in for the cloud: these
 * tests never reach a real project.
 */
interface Row {
  id: string;
  body: unknown;
  edited_at: string;
  deleted: boolean;
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

async function device(
  browser: Browser,
  rows: Map<string, Row>,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await context.route('**/auth/v1/**', (route) =>
    route.fulfill({ status: 200, headers: cors, json: {} }),
  );
  await context.route('**/rest/v1/rpc/delete_account', (route) => {
    if (route.request().method() === 'POST') rows.clear();
    return route.fulfill({ status: 204, headers: cors });
  });
  await context.route('**/rest/v1/ai_changes*', (route) =>
    route.fulfill({ status: 200, headers: cors, json: [] }),
  );
  await context.route('**/rest/v1/goals*', async (route) => {
    // A stand-in answers even offline, so it has to look.
    if (!(await page.evaluate(() => navigator.onLine))) return route.abort();
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: cors });
    }
    if (request.method() === 'POST') {
      const sent = request.postDataJSON() as Row[];
      const kept = sent.filter(({ id, edited_at }) => {
        const old = rows.get(id);
        return !old || Date.parse(edited_at) >= Date.parse(old.edited_at);
      });
      for (const row of kept) rows.set(row.id, row);
      return route.fulfill({ status: 201, headers: cors, json: kept });
    }
    const ids = new URL(request.url()).searchParams.get('id');
    const json = [...rows.values()].filter((r) => !ids || ids.includes(r.id));
    return route.fulfill({ status: 200, headers: cors, json });
  });
  await page.goto('/');
  await expect(page.getByTestId('taskboard')).toBeVisible();
  test.skip(
    !(await page.getByTestId('account-open').isVisible()),
    'Sync is not set up in .env.local',
  );
  return { context, page };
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
  await page.reload();
  await expect(page.getByTestId('account-open')).toHaveText(/Synced/);
}

async function addGoal(page: Page, text: string) {
  await page.getByTestId('create-input').fill(text);
  await page.getByTestId('create-submit').click();
}

const bubble = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

test('goals follow the person from one device to another', async ({
  browser,
}) => {
  const rows = new Map<string, Row>();
  const laptop = await device(browser, rows);
  const phone = await device(browser, rows);
  await addGoal(laptop.page, 'Learn guitar');
  await addGoal(phone.page, 'Fix my bike');

  // What each device already had is combined.
  await signIn(laptop.page);
  await signIn(phone.page);
  await expect(bubble(phone.page, 'Learn guitar')).toBeVisible();
  await expect(bubble(phone.page, 'Fix my bike')).toBeVisible();

  // An edit is sent after a pause, and seen when the other one looks again.
  await addGoal(phone.page, 'Read 40 books');
  await expect.poll(() => rows.size).toBe(3);
  await laptop.page.reload();
  await expect(bubble(laptop.page, 'Read 40 books')).toBeVisible();
  await expect(bubble(laptop.page, 'Fix my bike')).toBeVisible();

  // Signing out clears the device, not the account.
  await phone.page.getByTestId('account-open').click();
  await phone.page.getByTestId('account-sign-out').click();
  await expect(phone.page.getByTestId('account-open')).toHaveText(
    /Sync your goals/,
  );
  await expect(bubble(phone.page, 'Fix my bike')).toHaveCount(0);
  expect(rows.size).toBe(3);
  await laptop.context.close();
  await phone.context.close();
});

test('offline changes wait, and signing out does not lose them', async ({
  browser,
}) => {
  const rows = new Map<string, Row>();
  const { context, page } = await device(browser, rows);
  await signIn(page);
  await context.setOffline(true);
  await addGoal(page, 'Offline idea');
  const button = page.getByTestId('account-open');
  await expect(button).toHaveText(/Waiting to sync/);
  await button.click();
  await expect(page.getByTestId('account-card')).toContainText(
    'sam@example.com',
  );
  await page.getByTestId('account-sign-out').click();
  await expect(page.getByTestId('account-problem')).toBeVisible();
  await expect(bubble(page, 'Offline idea')).toBeAttached();
  expect(rows.size).toBe(0);

  // Back online, it goes by itself.
  await context.setOffline(false);
  await expect(button).toHaveText(/Synced/);
  expect(rows.size).toBe(1);
  await context.close();
});

test('deleting the account keeps the goals on this device', async ({
  browser,
}) => {
  const rows = new Map<string, Row>();
  const { context, page } = await device(browser, rows);
  await addGoal(page, 'Learn guitar');
  await signIn(page);
  await expect.poll(() => rows.size).toBe(1);
  await page.getByTestId('account-open').click();
  await page.getByTestId('account-delete').click();
  expect(rows.size).toBe(1);
  await page.getByTestId('account-delete-confirm').click();
  await expect(page.getByTestId('account-open')).toHaveText(/Sync your goals/);
  expect(rows.size).toBe(0);
  await expect(bubble(page, 'Learn guitar')).toBeVisible();
  await context.close();
});
