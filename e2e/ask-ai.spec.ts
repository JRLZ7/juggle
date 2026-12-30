import { expect, type Page, test } from '@playwright/test';

/**
 * Going to the person's AI app, with a stand-in for the account and the AI:
 * these tests never reach a real one.
 */
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

async function start(
  page: Page,
  { goals = ['Learn guitar'], connected = true, signedIn = true } = {},
) {
  await page
    .context()
    .route(/^https:\/\/(claude\.ai|chatgpt\.com)\//, (route) =>
      route.fulfill({ status: 200, body: 'AI' }),
    );
  await page.route('**/auth/v1/**', (route) =>
    route.fulfill({
      status: 200,
      headers: cors,
      json: route.request().url().includes('/grants')
        ? connected
          ? [{ client: { id: 'c1', name: 'Claude' }, scopes: [] }]
          : []
        : {},
    }),
  );
  await page.route('**/rest/v1/**', (route) =>
    route.fulfill({
      status: 200,
      headers: cors,
      json: route.request().url().includes('/goals')
        ? goals.map((text, index) => ({
            id: `g${index}`,
            deleted: false,
            edited_at: '2026-12-01T00:00:00.000Z',
            body: {
              id: `g${index}`,
              text,
              createdAt: '2026-12-01T00:00:00.000Z',
              deadline: null,
              tint: 'teal',
            },
          }))
        : [],
    }),
  );
  await page.goto('/');
  await expect(page.getByTestId('taskboard')).toBeVisible();
  test.skip(
    !(await page.getByTestId('account-open').isVisible()),
    'Sync is not set up in .env.local',
  );
  if (!signedIn) return;
  await page.evaluate(() => {
    window.localStorage.setItem(
      'juggle.auth.v1',
      JSON.stringify({
        access_token: 'token',
        refresh_token: 'refresh',
        token_type: 'bearer',
        expires_in: 86_400,
        expires_at: Math.floor(Date.now() / 1000) + 86_400,
        user: { id: 'u1', email: 'sam@example.com', aud: 'authenticated' },
      }),
    );
  });
  await page.reload();
  await expect(page.getByTestId('account-open')).toHaveText(/Synced/);
}

/** The message in the tab that `action` opens. */
async function sent(page: Page, action: () => Promise<void>) {
  const [tab] = await Promise.all([page.waitForEvent('popup'), action()]);
  const url = new URL(tab.url());
  await tab.close();
  return `${url.host}: ${url.searchParams.get('q')}`;
}

test('asks once which AI to use, then goes straight there', async ({
  page,
}) => {
  await start(page);
  await page.getByTestId('ask-ai-open').click();
  await page.getByTestId('ask-ai-setup').click();
  expect(
    await sent(page, () => page.getByTestId('ask-ai-claude').click()),
  ).toBe('claude.ai: Set up my goals with Juggle.');
  await expect(page.getByTestId('ask-ai-card')).toHaveCount(0);
  await expect(page.getByTestId('home-toast')).toContainText('Press send');

  await page.reload();
  await page.getByRole('button', { name: 'Learn guitar', exact: true }).click();
  expect(await sent(page, () => page.getByTestId('goal-refine').click())).toBe(
    'claude.ai: Refine my goal "Learn guitar" with Juggle.',
  );
  await page.getByTestId('details-close').click();

  // The choice can be changed.
  await page.getByTestId('ask-ai-open').click();
  await page.getByTestId('ask-ai-change').click();
  await page.getByTestId('ask-ai-chatgpt').click();
  expect(await sent(page, () => page.getByTestId('ask-ai-plan').click())).toBe(
    'chatgpt.com: Plan my week with Juggle.',
  );
});

test('goes there from a command', async ({ page }) => {
  await start(page);
  await page.getByTestId('commands-open').click();
  await page.keyboard.type('refine guitar');
  await expect(page.getByTestId('command-status')).toHaveText(
    /Open your AI to refine "Learn guitar"/,
  );
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('command-bar')).toHaveCount(0);
  expect(
    await sent(page, () => page.getByTestId('ask-ai-claude').click()),
  ).toBe('claude.ai: Refine my goal "Learn guitar" with Juggle.');
  await page.getByTestId('commands-open').click();
  await page.keyboard.type('check-in');
  expect(await sent(page, () => page.keyboard.press('Enter'))).toBe(
    'claude.ai: Do a check-in on my goals with Juggle.',
  );
});

test('the message can be copied instead', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await start(page, { goals: [] });
  await page.getByTestId('empty-set-up').click();
  await page.getByTestId('ask-ai-copy').click();
  await expect(page.getByTestId('ask-ai-copy')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'Set up my goals with Juggle.',
  );
});

test('first signs in and connects an AI', async ({ page }) => {
  await start(page, { signedIn: false });
  await page.getByTestId('ask-ai-open').click();
  await expect(page.getByTestId('account-google')).toBeVisible();

  await start(page, { connected: false });
  await page.getByTestId('ask-ai-open').click();
  await page.getByTestId('ask-ai-connect').click();
  await expect(page.getByTestId('ai-address')).toBeVisible();
});
