import { expect, type Page, test } from '@playwright/test';

import { countShown } from './count-shown';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('create-input')).toBeVisible();
});

const input = (page: Page) => page.getByTestId('command-input');
const status = (page: Page) => page.getByTestId('command-status');
const suggestions = (page: Page) => page.getByTestId('command-suggestion');
const bubble = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });

/** Types a command after the "/" that is already there, and runs it. */
async function run(page: Page, command: string) {
  await expect(input(page)).toHaveValue('/');
  await page.keyboard.type(command);
  await page.keyboard.press('Enter');
  await expect(input(page)).toHaveValue('/');
}

test('plans and finishes a goal by typing commands', async ({ page }) => {
  await page.keyboard.press('/');
  await expect(input(page)).toBeFocused();
  // Four more when an AI app could be connected.
  await expect(suggestions(page)).toHaveCount(
    (await page.getByTestId('account-open').count()) > 0 ? 15 : 11,
  );

  await page.keyboard.type('add goal Run a marathon by june 3');
  await expect(status(page)).toContainText('New goal "Run a marathon" · by');
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('Added "Run a marathon"');
  await run(page, 'add goal Learn guitar');
  await run(page, 'add step buy shoes today @ marathon');
  await expect(status(page)).toHaveText(
    'Added "buy shoes" to Run a marathon · Today',
  );
  await expect(page.getByTestId('taskboard-panel')).toContainText('buy shoes');

  // The line stays for the next command, and takes the last one back.
  const steps = await countShown(page, 'confetti');
  const goals = await countShown(page, 'confetti-shower');
  await run(page, 'done shoes');
  await expect.poll(steps).toBe(1);
  await page.getByTestId('command-undo').click();
  await expect(input(page)).toBeFocused();
  await run(page, 'done shoes');
  await run(page, 'done @ marathon');
  await expect.poll(goals).toBe(1);
  expect(await steps()).toBe(2);
  await run(page, 'delete @ guitar');
  expect(await goals()).toBe(1);
  await expect(bubble(page, 'Learn guitar')).toHaveCount(0);

  // Undo is still there after it closes.
  await page.keyboard.press('Escape');
  await expect(input(page)).toHaveCount(0);
  await page.keyboard.press('u');
  await expect(bubble(page, 'Learn guitar')).toBeVisible();
});

test('suggests goals after an @, and waits when two could be meant', async ({
  page,
}) => {
  await page.keyboard.press('/');
  await run(page, 'add goal Learn guitar');
  await run(page, 'add goal Learn piano');

  await page.keyboard.type('add step practice @ learn');
  await expect(status(page)).toHaveText('Which goal?');
  await expect(suggestions(page)).toHaveCount(2);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(input(page)).toHaveValue(/^\/add step practice @ Learn \w+$/);
  await expect(input(page)).toBeFocused();
  await expect(status(page)).toContainText('Add "practice" to Learn');
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('Added "practice" to Learn');

  // A day goes between the step and the @.
  await page.keyboard.type('due prac @ learn');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');

  await page.keyboard.press('/');
  await expect(input(page)).toBeFocused();
  await page.keyboard.type('add step practice @ drums');
  await expect(status(page)).toHaveText('No goal matches "drums".');
  await page.keyboard.press('Enter');
  await expect(input(page)).toHaveValue('/add step practice @ drums');
});

test('leaves room for the day of a step before the @', async ({ page }) => {
  await page.keyboard.press('/');
  await run(page, 'add goal Learn guitar');
  await run(page, 'add step Practice scales @ guitar');
  await page.keyboard.type('due prac @ guitar');
  await page.keyboard.press('Tab');
  await page.keyboard.type('today');
  await expect(input(page)).toHaveValue('/due Practice scales today @ guitar');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('taskboard-panel')).toContainText(
    'Practice scales',
  );
});

test('works on the open goal, and Escape closes only the commands', async ({
  page,
}) => {
  await page.keyboard.press('/');
  await run(page, 'add goal Learn guitar');
  await page.keyboard.press('Escape');
  await bubble(page, 'Learn guitar').click({ force: true });
  const card = page.getByTestId('details-card');
  await expect(card).toBeVisible();

  await page.keyboard.press('/');
  await run(page, 'add step tune it');
  await expect(card).toContainText('tune it');
  // A bare command never touches the whole goal.
  await page.keyboard.type('delete ');
  await page.keyboard.press('Escape');
  await expect(input(page)).toHaveCount(0);
  await expect(card).toBeVisible();

  // In a text field it is only a slash.
  await page.getByTestId('step-add-input').click();
  await page.keyboard.type('a/b');
  await expect(page.getByTestId('step-add-input')).toHaveValue('a/b');
  await expect(input(page)).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.keyboard.press('/');
  await run(page, 'delete @ guitar');
  await expect(card).toHaveCount(0);
});
