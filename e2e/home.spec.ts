import { expect, type Locator, type Page, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

async function createGoal(page: Page, text: string) {
  await page.getByTestId('create-input').fill(text);
  await page.getByTestId('create-submit').click();
  await expect(
    page.getByRole('button', { name: text, exact: true }),
  ).toBeVisible();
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
  const cuda = page.getByRole('button', {
    name: 'Learn CUDA basics',
    exact: true,
  });
  const marathon = page.getByRole('button', {
    name: 'Run a half marathon',
    exact: true,
  });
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
    .getByRole('button', { name: 'Learn CUDA basics', exact: true })
    .click({ button: 'right', force: true });
  await page.getByTestId('goal-menu-delete').click();
  await page.getByTestId('confirm-delete').click();
  await expect(
    page.getByRole('button', { name: 'Learn CUDA basics', exact: true }),
  ).toHaveCount(0);

  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Run a half marathon', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Learn CUDA basics', exact: true }),
  ).toHaveCount(0);
});

test('right-click opens the menu on a faded bubble during a search', async ({
  page,
}) => {
  await createGoal(page, 'Learn CUDA basics');
  await createGoal(page, 'Run a half marathon');
  await page.getByPlaceholder('Search your goals').fill('cuda');
  const marathon = page.getByRole('button', {
    name: 'Run a half marathon',
    exact: true,
  });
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
  const bubble = page.getByRole('button', { name: 'Learn CUDA', exact: true });
  await expect(bubble).toBeVisible();

  await bubble.click({ button: 'right', force: true });
  await expect(page.getByTestId('goal-menu-rename')).toBeVisible();

  await page.getByTestId('goal-menu-rename').click();
  await page.getByTestId('rename-input').fill('Learn CUDA deeply');
  await page.getByTestId('rename-save').click();
  const renamed = page.getByRole('button', {
    name: 'Learn CUDA deeply',
    exact: true,
  });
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
    .getByRole('button', { name: 'Read more', exact: true })
    .click({ button: 'right', force: true });
  // The dialog role appears once the menu is ready for keys.
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('goal-menu-rename')).toHaveCount(0);
});

test('a goal with the soonest deadline lands in the center', async ({
  page,
}) => {
  for (const name of ['Learn CUDA basics', 'Read more', 'Call grandma']) {
    await createGoal(page, name);
  }
  await page.getByTestId('when-chip-0').click();
  await createGoal(page, 'Ship the site');
  await page.waitForTimeout(900);
  const field = await page.getByTestId('bubble-field').boundingBox();
  const bubble = await page
    .getByRole('button', { name: 'Ship the site', exact: true })
    .boundingBox();
  if (!field || !bubble) throw new Error('Missing boxes');
  expect(
    Math.abs(bubble.x + bubble.width / 2 - (field.x + field.width / 2)),
  ).toBeLessThan(2);
  expect(
    Math.abs(bubble.y + bubble.height / 2 - (field.y + field.height / 2)),
  ).toBeLessThan(2);
});

test('the wheel pans the field and the recenter button brings it back', async ({
  page,
}) => {
  for (const name of ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']) {
    await createGoal(page, name);
  }
  const field = await page.getByTestId('bubble-field').boundingBox();
  if (!field) throw new Error('No bubble field');
  const centerOf = async (name: string) => {
    const box = await page
      .getByRole('button', { name, exact: true })
      .boundingBox();
    if (!box) throw new Error(`No bubble ${name}`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  await page.waitForTimeout(700);
  const before = await centerOf('One');
  await page.mouse.move(field.x + 10, field.y + 10);
  await page.mouse.wheel(120, 0);
  await page.waitForTimeout(700);
  const panned = await centerOf('One');
  expect(panned.x).toBeLessThan(before.x - 40);
  await page.getByTestId('field-recenter').click();
  await page.waitForTimeout(900);
  const back = await centerOf('One');
  expect(Math.abs(back.x - before.x)).toBeLessThan(2);
});

test('finishing a task on the taskboard moves the step to history', async ({
  page,
}) => {
  const now = Date.now();
  await page.evaluate((created) => {
    window.localStorage.setItem(
      'juggle.goals.v1',
      JSON.stringify([
        {
          id: 'g1',
          text: 'Ship the site',
          createdAt: created,
          deadline: null,
          tint: 'teal',
          steps: [
            { id: 's1', text: 'Write the intro', createdAt: created, order: 0 },
            { id: 's2', text: 'Pick a domain', createdAt: created, order: 1 },
          ],
        },
      ]),
    );
  }, new Date(now).toISOString());
  await page.reload();
  const row = page.getByTestId('task-g1');
  await expect(row).toContainText('Write the intro');
  await page.getByTestId('task-finish-g1').click();
  await expect(row).toContainText('Pick a domain');
  // Undo brings the step back; finishing it again moves on.
  await page.getByTestId('home-undo').click();
  await expect(row).toContainText('Write the intro');
  await expect(page.getByTestId('home-toast')).toHaveCount(0);
  await page.getByTestId('task-finish-g1').click();
  await expect(row).toContainText('Pick a domain');
  const saved = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('juggle.goals.v1') ?? '[]'),
  );
  expect(saved[0].history[0].text).toBe('Write the intro');
});

test('a missed deadline shows a calm notice once', async ({ page }) => {
  const past = new Date(Date.now() - 60_000).toISOString();
  await page.evaluate((deadline) => {
    window.localStorage.setItem(
      'juggle.goals.v1',
      JSON.stringify([
        {
          id: 'late',
          text: 'File taxes',
          createdAt: deadline,
          deadline,
          tint: 'coral',
        },
      ]),
    );
  }, past);
  await page.reload();
  const notice = page.getByTestId('missed-card');
  await expect(notice).toContainText(
    'This deadline passed. The goal is still yours.',
  );
  await page.getByTestId('missed-not-now').click();
  await expect(notice).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(notice).toHaveCount(0);
});

for (const modifier of ['Meta', 'Control'] as const) {
  test(`${modifier}+click opens the goal menu instead of the details card`, async ({
    page,
  }) => {
    await createGoal(page, 'Learn CUDA basics');
    await page
      .getByRole('button', { name: 'Learn CUDA basics', exact: true })
      .click({ modifiers: [modifier], force: true });
    await expect(page.getByTestId('goal-menu-rename')).toBeVisible();
    await expect(page.getByTestId('details-card')).toHaveCount(0);
  });
}

test('right-click on a bubble after its card was open still opens the menu', async ({
  page,
}) => {
  await createGoal(page, 'Learn CUDA basics');
  const bubble = page.getByRole('button', {
    name: 'Learn CUDA basics',
    exact: true,
  });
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
  const bubble = page.getByRole('button', {
    name: 'Learn CUDA basics',
    exact: true,
  });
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
    .getByRole('button', { name: 'Calabi-Yau ML', exact: true })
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

  await page
    .getByTestId('details-card')
    .getByText('Read the CICY paper')
    .click({ button: 'right' });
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
    .getByRole('button', { name: 'Calabi-Yau ML', exact: true })
    .click({ force: true });
  await expect(page.getByTestId('details-why')).toHaveValue(
    'Try real research',
  );
});

test('dev tools fill the field, miss a deadline and leave real goals alone', async ({
  page,
}) => {
  await createGoal(page, 'My real goal');
  const bubbles = page.locator('[data-testid^="bubble-sample-"]');

  await page.getByTestId('dev-tools').click();
  await page.getByTestId('dev-typical').click();
  await expect(bubbles).toHaveCount(12);
  await expect(page.getByTestId('missed-card')).toHaveCount(0);

  await page.getByTestId('dev-tools').click();
  await page.getByTestId('dev-miss').click();
  await expect(page.getByTestId('missed-card')).toContainText(
    'College essay draft',
  );
  await page.getByTestId('missed-not-now').click();

  await page.getByTestId('dev-tools').click();
  await page.getByTestId('dev-remove').click();
  await expect(bubbles).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'My real goal', exact: true }),
  ).toBeVisible();
  await expect(bubbles).toHaveCount(0);
});

test('shift+click selects goals to delete together, and undo restores them', async ({
  page,
}) => {
  for (const name of ['Alpha', 'Bravo', 'Charlie']) {
    await createGoal(page, name);
  }
  const bubble = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await page.waitForTimeout(700);
  await bubble('Alpha').click({ modifiers: ['Shift'], force: true });
  await bubble('Bravo').click({ modifiers: ['Shift'], force: true });
  await expect(page.getByTestId('selection-bar')).toContainText('2 selected');
  await expect(page.getByTestId('details-card')).toHaveCount(0);
  expect(await page.evaluate(() => `${window.getSelection()}`)).toBe('');

  await page.getByTestId('selection-delete').click();
  await expect(page.getByTestId('selection-bar')).toContainText(
    'Delete 2 goals?',
  );
  await page.getByTestId('selection-confirm-delete').click();
  await expect(bubble('Alpha')).toHaveCount(0);
  await expect(bubble('Bravo')).toHaveCount(0);
  await expect(bubble('Charlie')).toBeVisible();
  await expect(page.getByTestId('home-toast')).toContainText(
    'Deleted 2 goals.',
  );
  await page.getByTestId('home-undo').click();
  await expect(bubble('Alpha')).toBeVisible();
  await page.reload();
  await expect(bubble('Alpha')).toBeVisible();
  await expect(bubble('Bravo')).toBeVisible();
});

test('select mode focuses several goals, and Escape leaves it', async ({
  page,
}) => {
  for (const name of ['Alpha', 'Bravo', 'Charlie']) {
    await createGoal(page, name);
  }
  const bubble = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await page.waitForTimeout(700);
  await page.getByTestId('select-toggle').click();
  await bubble('Bravo').click({ force: true });
  await bubble('Charlie').click({ force: true });
  await page.getByTestId('selection-focus').click();
  await expect(page.getByTestId('selection-bar')).toHaveCount(0);
  await expect(bubble('Bravo')).toContainText('Focus');
  await expect(bubble('Charlie')).toContainText('Focus');
  await expect(bubble('Alpha')).not.toContainText('Focus');

  await page.getByTestId('select-toggle').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('selection-bar')).toHaveCount(0);
});
