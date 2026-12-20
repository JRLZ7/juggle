import { expect, test } from '@playwright/test';

test('home screen shows the search bar', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByPlaceholder('Search your goals')).toBeVisible();
});
