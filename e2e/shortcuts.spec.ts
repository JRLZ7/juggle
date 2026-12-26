import { expect, type Page, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('create-input')).toBeVisible();
});

/** Makes a goal with the keyboard alone; Enter also leaves the field. */
async function addGoal(page: Page, name: string) {
  await page.keyboard.press('n');
  await expect(page.getByTestId('create-input')).toBeFocused();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('create-input')).toHaveValue('');
  await expect(page.getByTestId('create-input')).not.toBeFocused();
}

const card = (page: Page) => page.getByTestId('details-card');

test('makes a goal, plans it and finishes a step without the mouse', async ({
  page,
}) => {
  await addGoal(page, 'Learn piano');
  await page.keyboard.press('Enter');
  await expect(card(page)).toContainText('Learn piano');

  await page.keyboard.press('a');
  await expect(page.getByTestId('step-add-input')).toBeFocused();
  // Letters typed in a field are only text.
  await page.keyboard.type('find a teacher today');
  await page.keyboard.press('Enter');
  // Enter with nothing more to add leaves the field, not the goal.
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('step-add-input')).not.toBeFocused();
  await expect(card(page)).toBeVisible();

  await page.keyboard.press('3');
  await expect(page.getByTestId('tab-notes')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('2');
  await expect(page.getByTestId('tab-history')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // The arrows go along the tabs, and stop at the end.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('tab-notes')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('tab-plan')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('p');
  await expect(page.getByTestId('details-toast')).toContainText('Focused.');
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await expect(page.getByText('Focus · 0/1')).toBeVisible();

  await page.keyboard.press('d');
  await expect(page.getByTestId('home-toast')).toContainText(
    'Finished "find a teacher"',
  );
  await expect(page.getByText('Focus · 1/1')).toBeVisible();
  await expect(page.getByTestId('home-undo-key')).toHaveText('U');
  await page.keyboard.press('u');
  await expect(page.getByText('Focus · 0/1')).toBeVisible();
});

test('moves between bubbles with the arrows and opens the middle one', async ({
  page,
}) => {
  for (const name of ['One', 'Two', 'Three', 'Four']) await addGoal(page, name);
  await page.keyboard.press('Enter');
  const first = await card(page).getByRole('heading').first().textContent();
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(card(page)).toBeVisible();
  const second = await card(page).getByRole('heading').first().textContent();
  expect(second).not.toBe(first);
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();

  // Back to the first, then picked in select mode.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('x');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-testid^="selected-"]')).toHaveCount(1);
  await expect(card(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid^="selected-"]')).toHaveCount(0);
});

test('brings a clicked goal to the middle and leaves it there', async ({
  page,
}) => {
  for (const name of ['One', 'Two', 'Three', 'Four']) await addGoal(page, name);
  await page.waitForTimeout(700);
  /** How far a bubble is from the middle of the field. */
  const away = async (name: string) => {
    const field = await page.getByTestId('bubble-field').boundingBox();
    const box = await page
      .getByRole('button', { name, exact: true })
      .boundingBox();
    if (!field || !box) throw new Error('Not on screen');
    return Math.hypot(
      box.x + box.width / 2 - field.x - field.width / 2,
      box.y + box.height / 2 - field.y - field.height / 2,
    );
  };
  for (const name of ['One', 'Two', 'Three']) {
    await page
      .getByRole('button', { name, exact: true })
      .click({ force: true });
    await expect(card(page)).toContainText(name);
    await page.getByTestId('details-close').click();
    await expect(card(page)).toBeHidden();
    await expect.poll(() => away(name)).toBeLessThan(2);
  }

  // The same for one found by searching, once the search is over.
  await page.keyboard.press('f');
  await page.keyboard.type('one');
  await page.keyboard.press('Enter');
  await expect(card(page)).toContainText('One');
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await page.waitForTimeout(700);
  expect(await away('One')).toBeLessThan(2);
});

test('searches, and hides Today', async ({ page }) => {
  await addGoal(page, 'Read a novel');
  await addGoal(page, 'Run');
  await page.keyboard.press('f');
  await page.keyboard.type('novel');
  await page.keyboard.press('Enter');
  await expect(card(page)).toContainText('Read a novel');
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await expect(page.getByTestId('search-input')).toHaveValue('');

  // One Escape leaves a search. Without a match, Enter stays to fix it.
  await page.keyboard.press('f');
  await page.keyboard.type('zzz');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('search-input')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('search-input')).toHaveValue('');
  await expect(page.getByTestId('search-input')).not.toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.getByTestId('taskboard-panel')).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('taskboard-panel')).toBeVisible();
});

test('changes, swaps, clears and resets shortcuts', async ({ page }) => {
  await page.getByTestId('settings-open').click();
  const settings = page.getByTestId('shortcuts-card');
  const key = (id: string) => page.getByTestId(`key-${id}`);

  await key('new-goal').click();
  await page.keyboard.press('/');
  await expect(settings.getByRole('alert')).toContainText('can’t be');
  await page.keyboard.press('g');
  await expect(key('new-goal')).toHaveText('G');

  // Taken by Search, so it asks first.
  await key('today').click();
  await page.keyboard.press('f');
  await expect(settings.getByRole('alert')).toContainText('used by "Search"');
  await page.getByTestId('key-swap').click();
  await expect(key('today')).toHaveText('F');
  await expect(key('search')).toHaveText('Tab');

  // Tab can be given to an action like any other key.
  await key('today').click();
  await page.keyboard.press('Tab');
  await page.getByTestId('key-swap').click();
  await expect(key('today')).toHaveText('Tab');

  await key('finish').click();
  await page.getByTestId('key-clear').click();
  await expect(key('finish')).toHaveText('–');

  // Escape stops a change first, and only then closes.
  await key('undo').click();
  await page.keyboard.press('Escape');
  await expect(key('undo')).toHaveText('U');
  await expect(settings).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();

  await page.reload();
  await expect(page.getByTestId('create-input')).toBeVisible();
  await page.keyboard.press('g');
  await expect(page.getByTestId('create-input')).toBeFocused();
  await page.keyboard.press('Escape');

  await page.keyboard.press('?');
  await expect(settings).toContainText('Keyboard shortcuts');
  await page.getByTestId('shortcuts-change').click();
  await page.getByTestId('shortcuts-reset').click();
  await expect(key('new-goal')).toHaveText('N');
  await expect(page.getByTestId('shortcuts-reset')).toBeHidden();
});

test('goes between the name and the date of a new goal with the arrows', async ({
  page,
}) => {
  const name = page.getByTestId('create-input');
  const when = page.getByTestId('create-when');
  await page.keyboard.press('n');
  await page.keyboard.type('Learn');
  await page.keyboard.press('ArrowDown');
  await expect(when).toBeFocused();
  await page.keyboard.type('2 weeks');
  await page.keyboard.press('ArrowUp');
  await expect(name).toBeFocused();
  await page.keyboard.type(' piano');
  await expect(name).toHaveValue('Learn piano');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Learn piano', exact: true }),
  ).toBeVisible();
  await expect(when).toHaveValue('');
  await expect(when).not.toBeFocused();
});

test('adds several steps in a row, and one Escape closes the goal', async ({
  page,
}) => {
  await addGoal(page, 'Learn piano');
  await page.keyboard.press('Enter');
  await page.keyboard.press('a');
  await page.keyboard.type('find a teacher');
  await page.keyboard.press('Enter');
  await page.keyboard.type('buy a keyboard');
  await page.keyboard.press('Enter');
  await expect(card(page)).toContainText('find a teacher');
  await expect(card(page)).toContainText('buy a keyboard');

  // With something typed, Escape only leaves the field.
  await page.keyboard.type('half a thou');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('step-add-input')).not.toBeFocused();
  await expect(card(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();

  await page.keyboard.press('Enter');
  await page.keyboard.press('a');
  await expect(page.getByTestId('step-add-input')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
});

test('leaves the browser its own shortcuts', async ({ page }) => {
  // Tab goes on to the next field while typing.
  await page.keyboard.press('n');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('create-input')).not.toBeFocused();
  await expect(page.getByTestId('taskboard-panel')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.keyboard.press('ControlOrMeta+f');
  await expect(page.getByTestId('search-input')).not.toBeFocused();
});
