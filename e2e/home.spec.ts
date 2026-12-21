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

/** Where a bubble's wrapper sits, ignoring its drift (a transform). */
function spotOf(page: Page, name: string) {
  return page.getByRole('button', { name }).evaluate((el) => {
    const style = (el.parentElement as HTMLElement).style;
    return `${style.left} ${style.top}`;
  });
}

test('creating a goal leaves the other bubbles where they were', async ({
  page,
}) => {
  const names = ['Learn CUDA basics', 'Run a half marathon', 'Read more'];
  for (const name of names) await createGoal(page, name);
  // Let any glide from the last create settle.
  await page.waitForTimeout(600);
  const before = await Promise.all(names.map((name) => spotOf(page, name)));

  await createGoal(page, 'Call grandma');
  await page.waitForTimeout(600);
  const after = await Promise.all(names.map((name) => spotOf(page, name)));
  expect(after).toEqual(before);
});

test('clicking empty field space clears the selection', async ({ page }) => {
  await createGoal(page, 'Learn CUDA basics');
  const bubble = page.getByRole('button', { name: 'Learn CUDA basics' });
  // The selection ring sits next to the bubble's button.
  const ring = page.locator('[data-testid^="ring-"]');
  // Drifting bubbles never hold still, so skip the stability wait.
  // Tapping opens the details card and selects the goal; the ring stays
  // after the card closes.
  await bubble.click({ force: true });
  await page.getByTestId('details-close').click();
  await expect(page.getByTestId('details-card')).toHaveCount(0);
  await expect(ring).toHaveCount(1);
  const field = await page.getByTestId('bubble-field').boundingBox();
  if (!field) throw new Error('No bubble field');
  await page.mouse.click(field.x + 8, field.y + 8);
  await expect(ring).toHaveCount(0);
});

for (const modifier of ['Meta', 'Control'] as const) {
  test(`${modifier}+click opens the goal menu instead of the details card`, async ({
    page,
  }) => {
    await createGoal(page, 'Learn CUDA basics');
    await page
      .getByRole('button', { name: 'Learn CUDA basics' })
      .click({ modifiers: [modifier], force: true });
    await expect(page.getByTestId('goal-menu-rename')).toBeVisible();
    await expect(page.getByTestId('details-card')).toHaveCount(0);
  });
}

test('right-click on a bubble after its card was open still opens the menu', async ({
  page,
}) => {
  await createGoal(page, 'Learn CUDA basics');
  const bubble = page.getByRole('button', { name: 'Learn CUDA basics' });
  await bubble.click({ force: true });
  await page.getByTestId('details-close').click();
  await expect(page.getByTestId('details-card')).toHaveCount(0);
  await bubble.click({ button: 'right', force: true });
  await expect(page.getByTestId('goal-menu-rename')).toBeVisible();
  await expect(page.getByTestId('details-card')).toHaveCount(0);
});

test('a click right after a right-click (Mac Ctrl+click) does not open the card', async ({
  page,
}) => {
  await createGoal(page, 'Learn CUDA basics');
  const bubble = page.getByRole('button', { name: 'Learn CUDA basics' });
  // Safari on a Mac sends contextmenu and then click for Ctrl+click.
  await bubble.evaluate((el) => {
    const init = { bubbles: true, cancelable: true, ctrlKey: true };
    el.dispatchEvent(new MouseEvent('contextmenu', init));
    el.dispatchEvent(new MouseEvent('click', { ...init, ctrlKey: false }));
  });
  await expect(page.getByTestId('goal-menu-rename')).toBeVisible();
  await expect(page.getByTestId('details-card')).toHaveCount(0);
});

test('groups steps under a milestone and attaches a link from the step panel', async ({
  page,
}) => {
  await createGoal(page, 'Calabi-Yau ML');
  await page
    .getByRole('button', { name: 'Calabi-Yau ML' })
    .click({ force: true });
  await page.getByTestId('details-why').fill('Try real research');
  await page.getByTestId('details-why').press('Enter');

  await page.getByTestId('steps-see-all').click();
  await page.getByTestId('steps-edit').click();
  await page.getByTestId('milestone-add').click();
  await page.getByTestId('milestone-add-input').fill('Learn the math');
  await page.getByTestId('milestone-add-input').press('Enter');
  await page.getByTestId('steps-edit').click();
  const add = page.getByTestId('step-add-milestone-input');
  await add.fill('Read the CICY paper');
  await add.press('Enter');
  // Return keeps the field focused for the next step.
  await add.pressSequentially('Watch a lecture');
  await add.press('Enter');
  await expect(page.getByTestId('milestone-count')).toHaveText('0 of 2');

  await page.getByText('Read the CICY paper').click({ button: 'right' });
  await expect(page.getByTestId('step-panel')).toBeVisible();
  await expect(page.getByTestId('resource-suggestion')).toContainText(
    'Paper link',
  );
  await page.getByTestId('resource-add').click();
  await page.getByTestId('resource-input').fill('arxiv.org/abs/1708.07907');
  await page.getByTestId('resource-save').click();
  await expect(page.getByTestId('resource-link')).toContainText(
    'arXiv 1708.07907',
  );
  await page.getByTestId('step-panel-close').click();
  await expect(page.getByTestId('resource-badge')).toContainText('1');

  await page.getByTestId('details-back').click();
  await expect(page.getByTestId('milestone-status')).toContainText(
    'Milestone 1 of 1',
  );
  await page.getByTestId('step-check').first().click();
  await expect(page.getByTestId('history-entry')).toContainText(
    'Learn the math',
  );
  await expect(page.getByTestId('milestone-count')).toHaveText('1 of 2');

  await page.reload();
  await page
    .getByRole('button', { name: 'Calabi-Yau ML' })
    .click({ force: true });
  await expect(page.getByTestId('details-why')).toHaveValue(
    'Try real research',
  );
});
