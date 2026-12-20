import { expect, test } from '@playwright/test';

test('home screen shows the search bar', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByPlaceholder('Search your goals')).toBeVisible();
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
