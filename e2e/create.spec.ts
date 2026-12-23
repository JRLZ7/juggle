import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

test('types a deadline, accepts the guess and saves the range', async ({
  page,
}) => {
  const when = page.getByTestId('create-when');
  await page.getByTestId('create-input').fill('Ship the site');
  await when.fill('2-3 weeks');
  await expect(page.getByTestId('when-guess')).toContainText(' to ');

  // The first Return accepts the guess, the second adds the goal.
  await when.press('Enter');
  await expect(when).toBeFocused();
  await expect(page.getByTestId('when-guess')).toHaveAccessibleName(/clear$/);
  await when.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Ship the site', exact: true }),
  ).toBeVisible();
  await expect(when).toHaveValue('');
  await expect(page.getByTestId('when-chip-0')).toBeVisible();

  await page.reload();
  await page
    .getByRole('button', { name: 'Ship the site', exact: true })
    .click({ force: true });
  await expect(page.getByTestId('details-deadline')).toContainText('aim for');
});

test('an unreadable deadline creates nothing', async ({ page }) => {
  await page.getByTestId('create-input').fill('Ship the site');
  await page.getByTestId('create-when').fill('whenever');
  await page.getByTestId('create-submit').click();
  await expect(page.getByTestId('create-error')).toHaveText(
    'Try a date like Mar 3, or 2 weeks',
  );
  await expect(
    page.getByRole('button', { name: 'Ship the site', exact: true }),
  ).toHaveCount(0);
});

test('the deadline row keeps one height in every state', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const height = async () =>
    (await page.getByTestId('bubble-field').boundingBox())?.height;
  const before = await height();
  await page.getByTestId('when-chip-1').click();
  expect(await height()).toBe(before);
  await page.getByTestId('create-when').fill('whenever');
  expect(await height()).toBe(before);
});
