import { expect, test } from '@playwright/test';

test('home screen shows the app name', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Juggle')).toBeVisible();
});
