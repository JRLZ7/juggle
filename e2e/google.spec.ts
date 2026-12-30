import { expect, type Page, test } from '@playwright/test';

/** Coming back from Google, with a stand-in for the account. */
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

async function start(page: Page) {
  const sent: Record<string, unknown>[] = [];
  await page.route('**/rest/v1/**', (route) =>
    route.fulfill({ status: 200, headers: cors, json: [] }),
  );
  await page.route('**/auth/v1/**', (route) => {
    const request = route.request();
    if (request.method() === 'POST' && request.url().includes('id_token')) {
      sent.push(request.postDataJSON());
    }
    return route.fulfill({
      status: 200,
      headers: cors,
      json: {
        access_token: 'token',
        refresh_token: 'refresh',
        token_type: 'bearer',
        expires_in: 86_400,
        user: { id: 'u1', email: 'sam@example.com', aud: 'authenticated' },
      },
    });
  });
  await page.goto('/');
  await expect(page.getByTestId('taskboard')).toBeVisible();
  test.skip(
    !(await page.getByTestId('account-open').isVisible()),
    'Sync is not set up in .env.local',
  );
  // What the page keeps when it leaves for Google.
  await page.evaluate(() =>
    window.sessionStorage.setItem(
      'juggle.google.v1',
      JSON.stringify({ state: 's1', nonce: 'n1', returnTo: '/' }),
    ),
  );
  return sent;
}

test('comes back from Google signed in', async ({ page }) => {
  const sent = await start(page);
  await page.goto('/oauth/google#state=s1&id_token=t1');
  await expect(page.getByTestId('account-open')).toHaveText(/Synced/);
  expect(sent).toEqual([
    expect.objectContaining({ id_token: 't1', nonce: 'n1' }),
  ]);
  // Nothing of the sign-in stays in the address.
  expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe('/');
});

test('goes back to where it was when the person cancels', async ({ page }) => {
  const sent = await start(page);
  await page.goto('/oauth/google#state=s1&error=access_denied');
  await expect(page.getByTestId('account-open')).toHaveText(/Sync your goals/);
  expect(sent).toEqual([]);
});

test('refuses a sign-in that started somewhere else', async ({ page }) => {
  const sent = await start(page);
  await page.goto('/oauth/google#state=other&id_token=t1');
  await expect(page.getByTestId('google-card')).toContainText(
    'Sign-in did not work',
  );
  expect(sent).toEqual([]);
  await page.getByTestId('google-home').click();
  await expect(page.getByTestId('taskboard')).toBeVisible();
});
