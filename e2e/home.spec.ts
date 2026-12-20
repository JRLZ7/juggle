import { expect, type Locator, type Page, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

async function createGoal(page: Page, text: string) {
  await page.getByTestId('create-input').fill(text);
  await page.getByTestId('create-submit').click();
  await expect(page.getByRole('button', { name: text })).toBeVisible();
}

function opacityOf(bubble: Locator) {
  // The fade lives on the animated wrapper around the pressable.
  return bubble.evaluate((el) =>
    Number(getComputedStyle(el.parentElement as HTMLElement).opacity),
  );
}

test('creates goals, fades non-matches in search and keeps them after reload', async ({
  page,
}) => {
  await expect(page.getByPlaceholder('Search your goals')).toBeVisible();
  await createGoal(page, 'Learn CUDA basics');
  await createGoal(page, 'Run a half marathon');

  await page.getByPlaceholder('Search your goals').fill('cuda');
  const cuda = page.getByRole('button', { name: 'Learn CUDA basics' });
  const marathon = page.getByRole('button', { name: 'Run a half marathon' });
  await expect.poll(() => opacityOf(marathon)).toBeLessThan(0.2);
  await expect.poll(() => opacityOf(cuda)).toBe(1);

  await page.reload();
  await expect(cuda).toBeVisible();
  await expect(marathon).toBeVisible();
});

test('deletes a goal from its right-click menu and it stays gone after reload', async ({
  page,
}) => {
  await createGoal(page, 'Learn CUDA basics');
  await createGoal(page, 'Run a half marathon');

  await page
    .getByRole('button', { name: 'Learn CUDA basics' })
    .click({ button: 'right', force: true });
  await page.getByTestId('goal-menu-delete').click();
  await page.getByTestId('confirm-delete').click();
  await expect(
    page.getByRole('button', { name: 'Learn CUDA basics' }),
  ).toHaveCount(0);

  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Run a half marathon' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Learn CUDA basics' }),
  ).toHaveCount(0);
});

test('right-click opens the menu on a faded bubble during a search', async ({
  page,
}) => {
  await createGoal(page, 'Learn CUDA basics');
  await createGoal(page, 'Run a half marathon');
  await page.getByPlaceholder('Search your goals').fill('cuda');
  const marathon = page.getByRole('button', { name: 'Run a half marathon' });
  await expect.poll(() => opacityOf(marathon)).toBeLessThan(0.2);

  await marathon.click({ button: 'right', force: true });
  await expect(page.getByTestId('goal-menu-rename')).toBeVisible();
});

test('right-click opens the goal menu, then renames and deletes', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('create-input').fill('Learn CUDA');
  await page.getByTestId('create-submit').click();
  const bubble = page.getByRole('button', { name: 'Learn CUDA' });
  await expect(bubble).toBeVisible();

  await bubble.click({ button: 'right', force: true });
  await expect(page.getByTestId('goal-menu-rename')).toBeVisible();

  await page.getByTestId('goal-menu-rename').click();
  await page.getByTestId('rename-input').fill('Learn CUDA deeply');
  await page.getByTestId('rename-save').click();
  const renamed = page.getByRole('button', { name: 'Learn CUDA deeply' });
  await expect(renamed).toBeVisible();

  await renamed.click({ button: 'right', force: true });
  await page.getByTestId('goal-menu-delete').click();
  await page.getByTestId('confirm-delete').click();
  await expect(renamed).toHaveCount(0);
});

test('Escape closes the goal menu', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('create-input').fill('Read more');
  await page.getByTestId('create-submit').click();
  await page
    .getByRole('button', { name: 'Read more' })
    .click({ button: 'right', force: true });
  // The dialog role appears once the menu is ready for keys.
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('goal-menu-rename')).toHaveCount(0);
});
