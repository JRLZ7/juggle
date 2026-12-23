import { expect, type Page, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

async function openNewGoal(page: Page, text: string) {
  await page.getByTestId('create-input').fill(text);
  await page.getByTestId('create-submit').click();
  await page
    .getByRole('button', { name: text, exact: true })
    .click({ force: true });
  await expect(page.getByTestId('details-card')).toBeVisible();
}

test('the why of a brand new goal can be clicked anywhere and typed', async ({
  page,
}) => {
  await openNewGoal(page, 'Learn guitar');
  await expect(page.getByTestId('details-progress')).toBeVisible();
  // The icon at the left edge, not the text field itself.
  await page
    .getByTestId('details-why-box')
    .click({ position: { x: 14, y: 14 } });
  await expect(page.getByTestId('details-why')).toBeFocused();
  await page.keyboard.type('Playing with friends');
  await page.keyboard.press('Enter');
  await page.reload();
  await page
    .getByRole('button', { name: 'Learn guitar', exact: true })
    .click({ force: true });
  await expect(page.getByTestId('details-why')).toHaveValue(
    'Playing with friends',
  );
});

test('finished steps line up sideways, open on a click and can be undone', async ({
  page,
}) => {
  await openNewGoal(page, 'Learn guitar');
  const add = page.getByTestId('step-add-input');
  await add.fill('Tune it');
  await add.press('Enter');
  await add.fill('Learn a chord');
  await add.press('Enter');
  const entries = page
    .getByTestId('history-strip')
    .getByTestId('history-entry');

  await page.getByTestId('step-check').first().click();
  await expect(entries).toHaveCount(1);
  await page.getByTestId('step-check').first().click();
  await expect(entries).toHaveCount(2);

  // Both were finished today, yet they sit side by side, newest right.
  await expect(entries.last()).toContainText('Learn a chord');
  // Measured together, since the card may still be settling.
  const [first, last] = await entries.evaluateAll((tiles) =>
    tiles.map((tile) => {
      const { x, y } = tile.getBoundingClientRect();
      return { x, y };
    }),
  );
  expect(last?.y).toBe(first?.y);
  expect(last?.x ?? 0).toBeGreaterThan(first?.x ?? 0);

  await page.getByTestId('details-undo').click();
  await expect(entries).toHaveCount(1);
  await expect(page.getByTestId('step-row')).toContainText('Learn a chord');

  await entries.first().click();
  await expect(page.getByTestId('step-panel')).toBeVisible();
});
