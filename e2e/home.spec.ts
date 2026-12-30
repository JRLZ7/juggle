import { expect, type Locator, type Page, test } from '@playwright/test';

import { countShown } from './count-shown';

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

test('goes through every goal that matches a search', async ({ page }) => {
  for (const name of ['Read a novel', 'Run', 'Read a paper', 'Read the news']) {
    await createGoal(page, name);
  }
  const search = page.getByPlaceholder('Search your goals');
  const count = page.getByTestId('match-count');
  const field = await page.getByTestId('bubble-field').boundingBox();
  if (!field) throw new Error('No bubble field');
  /** The goal resting in the middle of the field. */
  const middle = async () => {
    await page.waitForTimeout(700);
    return page.evaluate(
      ([x, y]) =>
        document
          .elementFromPoint(x ?? 0, y ?? 0)
          ?.closest('[data-testid^="bubble-"]')
          ?.getAttribute('aria-label'),
      [field.x + field.width / 2, field.y + field.height / 2],
    );
  };

  await search.fill('run');
  await expect(count).toBeHidden();
  await search.fill('read');
  await expect(count).toHaveText('1 of 3');
  const seen = [await middle()];
  await search.press('ArrowDown');
  await expect(count).toHaveText('2 of 3');
  seen.push(await middle());
  await page.getByTestId('match-next').click();
  await expect(count).toHaveText('3 of 3');
  seen.push(await middle());
  expect([...seen].sort()).toEqual([
    'Read a novel',
    'Read a paper',
    'Read the news',
  ]);

  await search.press('ArrowDown');
  await expect(count).toHaveText('1 of 3');
  expect(await middle()).toBe(seen[0]);
  await search.press('Shift+Enter');
  await expect(count).toHaveText('3 of 3');
  await search.press('ArrowUp');
  await expect(count).toHaveText('2 of 3');
  expect(await middle()).toBe(seen[1]);
  await expect(search).toBeFocused();
});

test('fast presses all count, and the match stays in the middle when the field changes size', async ({
  page,
}) => {
  const names = ['Read a novel', 'Read a paper', 'Read the news', 'Read mail'];
  for (const name of [...names, 'Run', 'Swim', 'Sleep']) {
    await createGoal(page, name);
  }
  const search = page.getByPlaceholder('Search your goals');
  await search.fill('read');
  // Two presses before the page can draw in between.
  await search.evaluate((input) => {
    for (let i = 0; i < 2; i++) {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      );
    }
  });
  await expect(page.getByTestId('match-count')).toHaveText('3 of 4');

  const middle = async () => {
    await page.waitForTimeout(900);
    const field = await page.getByTestId('bubble-field').boundingBox();
    if (!field) throw new Error('No bubble field');
    const found: string[] = [];
    for (const name of names) {
      const box = await page
        .getByRole('button', { name, exact: true })
        .first()
        .boundingBox();
      if (!box) continue;
      const dx = box.x + box.width / 2 - (field.x + field.width / 2);
      const dy = box.y + box.height / 2 - (field.y + field.height / 2);
      if (Math.hypot(dx, dy) < 2) found.push(name);
    }
    return found;
  };
  const before = await middle();
  expect(before).toHaveLength(1);
  await page.setViewportSize({ width: 420, height: 900 });
  expect(await middle()).toEqual(before);
});

test('Enter opens the match in the middle, or picks it while selecting', async ({
  page,
}) => {
  await createGoal(page, 'Read a novel');
  await createGoal(page, 'Read a paper');
  const search = page.getByPlaceholder('Search your goals');
  const count = page.getByTestId('match-count');
  const card = page.getByTestId('details-card');

  await search.fill('read');
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  // Closing the goal ends the search that found it.
  await expect(search).toHaveValue('');

  await page.getByTestId('select-toggle').click();
  await search.fill('read');
  await search.press('ArrowDown');
  await expect(count).toHaveText('2 of 2');
  await search.press('Enter');
  await expect(page.getByText('1 selected')).toBeVisible();
  await expect(card).toBeHidden();
  await expect(count).toHaveText('2 of 2');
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

test('a right-drag moves the bubbles, and only a right-click opens the menu', async ({
  page,
}) => {
  for (const name of ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']) {
    await createGoal(page, name);
  }
  await page.waitForTimeout(700);
  const bubble = page.getByRole('button', { name: 'One', exact: true });
  const center = async () => {
    const box = await bubble.boundingBox();
    if (!box) throw new Error('No bubble');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const menu = page.getByTestId('goal-menu-card');
  const start = await center();

  await page.mouse.move(start.x, start.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(start.x - 60, start.y, { steps: 6 });
  expect((await center()).x).toBeLessThan(start.x - 30);
  await page.mouse.up({ button: 'right' });
  // Windows asks for the menu after the release instead of on the press.
  await bubble.dispatchEvent('contextmenu');
  await page.waitForTimeout(900);
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId('details-card')).toHaveCount(0);

  const now = await center();
  await page.mouse.move(now.x, now.y);
  await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(700);
  await expect(menu).toHaveCount(0);
  await page.mouse.up({ button: 'right' });
  await expect(menu).toBeVisible();
});

test('the goal menu ends with Cancel, which changes nothing', async ({
  page,
}) => {
  await createGoal(page, 'Learn guitar');
  const bubble = page.getByRole('button', {
    name: 'Learn guitar',
    exact: true,
  });
  await bubble.click({ button: 'right', force: true });
  await expect(
    page.getByTestId('goal-menu-card').getByRole('button'),
  ).toHaveText(['Focus', 'Rename', 'Delete', 'Cancel']);
  await page.getByTestId('goal-menu-cancel').click();
  await expect(page.getByTestId('goal-menu-card')).toHaveCount(0);
  await expect(bubble).toBeVisible();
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

/** Two goals: one with two steps today and one undated, one undated only. */
async function seedToday(page: Page) {
  await page.evaluate(() => {
    const created = new Date().toISOString();
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const due = end.toISOString();
    const base = { createdAt: created, deadline: null };
    window.localStorage.setItem(
      'juggle.goals.v1',
      JSON.stringify([
        {
          ...base,
          id: 'g1',
          text: 'Ship the site',
          tint: 'teal',
          steps: [
            {
              id: 's1',
              text: 'Write the intro',
              createdAt: created,
              order: 0,
              due,
            },
            {
              id: 's2',
              text: 'Pick a domain',
              createdAt: created,
              order: 1,
              due,
            },
            { id: 's3', text: 'Tell friends', createdAt: created, order: 2 },
          ],
        },
        {
          ...base,
          id: 'g2',
          text: 'Read more',
          tint: 'purple',
          steps: [
            { id: 'b1', text: 'Pick a book', createdAt: created, order: 0 },
          ],
        },
      ]),
    );
  });
  await page.reload();
  // Keys pressed before the page is ready are lost.
  await expect(page.getByTestId('bubble-g1')).toBeVisible();
}

test('finishing a task on the taskboard moves the step to history', async ({
  page,
}) => {
  await seedToday(page);
  const row = page.getByTestId('task-s2');
  await expect(row).toContainText('Pick a domain');
  await page.getByTestId('task-finish-s2').click();
  await expect(row).toHaveCount(0);
  // Undo brings the step back; finishing it again moves on.
  await page.getByTestId('home-undo').click();
  await expect(row).toContainText('Pick a domain');
  await expect(page.getByTestId('home-toast')).toHaveCount(0);
  await page.getByTestId('task-finish-s2').click();
  await expect(row).toHaveCount(0);
  const saved = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('juggle.goals.v1') ?? '[]'),
  );
  expect(saved[0].history[0].text).toBe('Pick a domain');
});

test('a done goal leaves the field and waits at the end of Today', async ({
  page,
}) => {
  await seedToday(page);
  await expect(page.getByTestId('done-goals')).toHaveCount(0);
  await page.evaluate(() => {
    const key = 'juggle.goals.v1';
    const goals = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    goals[1].doneAt = new Date().toISOString();
    window.localStorage.setItem(key, JSON.stringify(goals));
  });
  await page.reload();
  await expect(page.getByTestId('bubble-g1')).toBeVisible();
  await expect(page.getByTestId('bubble-g2')).toHaveCount(0);
  // Its next step was the only one for spare time.
  await expect(page.getByTestId('if-time')).toHaveCount(0);
  const toggle = page.getByTestId('done-goals-toggle');
  await expect(toggle).toHaveText(/Goals done\s*\(1\)/);
  await expect(page.getByTestId('done-goal-g2')).toHaveCount(0);
  await toggle.click();
  await page.getByTestId('done-goal-g2').click();
  await expect(page.getByTestId('details-card')).toContainText('Read more');
});

test('a bubble counts its steps for today', async ({ page }) => {
  await seedToday(page);
  const count = page.getByTestId('today-count-g1');
  await expect(count).toHaveText('0/2');
  // Nothing planned today, so nothing to count.
  await expect(page.getByTestId('bubble-g2')).toBeVisible();
  await expect(page.getByTestId('today-count-g2')).toBeHidden();
  await page.getByTestId('task-finish-s2').click();
  await expect(count).toHaveText('1/2');
  await page.getByText('Undo').click();
  await expect(count).toHaveText('0/2');
});

test('goals with steps left today sit in the center', async ({ page }) => {
  await seedToday(page);
  // Due tomorrow, but nothing planned for today.
  await page.evaluate(() => {
    const key = 'juggle.goals.v1';
    const goals = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    goals[1].deadline = new Date(Date.now() + 86_400_000).toISOString();
    window.localStorage.setItem(key, JSON.stringify(goals));
  });
  await page.reload();
  const width = async (id: string) =>
    (await page.getByTestId(`bubble-${id}`).boundingBox())?.width ?? 0;
  const lead = async () => (await width('g1')) - (await width('g2'));
  await expect.poll(lead).toBeGreaterThan(20);
  // Done for today, it makes room for the sooner deadline.
  await page.getByTestId('task-finish-s2').click();
  await page
    .getByTestId('today-big')
    .getByText('Done', { exact: true })
    .click();
  await expect.poll(lead).toBeLessThan(-20);
});

test('Today lines up: its title with Select, and the buttons of each step', async ({
  page,
}) => {
  await seedToday(page);
  const middleOf = async (id: string) => {
    const box = await page.getByTestId(id).boundingBox();
    if (!box) throw new Error(`No ${id}`);
    return box.y + box.height / 2;
  };
  const apart = async (a: string, b: string) =>
    Math.abs((await middleOf(a)) - (await middleOf(b)));
  await expect(page.getByTestId('task-s2')).toBeVisible();
  expect(await apart('today-title', 'select-toggle')).toBeLessThan(1);
  expect(await apart('task-finish-s2', 'task-s2')).toBeLessThan(1);
  expect(await apart('task-finish-s2', 'task-focus-s2')).toBeLessThan(1);
});

test('counts only the steps planned for today', async ({ page }) => {
  await seedToday(page);
  const count = page.getByTestId('today-title');
  await expect(count).toHaveText('Today (2)');
  await page.getByTestId('if-time-toggle').click();
  await expect(page.getByTestId('task-b1')).toBeVisible();
  await expect(page.getByTestId('task-s3')).toHaveCount(0);
  await page.getByTestId('task-finish-s2').click();
  await expect(count).toHaveText('Today (1)');
  await page.getByTestId('today-big-done').click();
  await expect(count).toHaveText('Today');
  await expect(page.getByTestId('today-free')).toContainText(
    'All done for today',
  );
  await expect(page.getByTestId('today-big')).toHaveCount(0);
});

test('Today stays hidden after a reload until it is asked for', async ({
  page,
}) => {
  await seedToday(page);
  const panel = page.getByTestId('taskboard-panel');
  const field = page.getByTestId('bubble-field');
  const widthOf = async () => (await field.boundingBox())?.width ?? 0;
  await expect(panel).toBeVisible();
  const beside = await widthOf();
  // The arrow sits between the bubbles and the steps, over neither.
  const arrow = await page.getByTestId('today-collapse').boundingBox();
  const bubbles = await field.boundingBox();
  const step = await page.getByTestId('task-finish-s2').boundingBox();
  if (!arrow || !bubbles || !step) throw new Error('Nothing to measure');
  expect(arrow.x).toBeGreaterThanOrEqual(bubbles.x + bubbles.width);
  expect(arrow.x + arrow.width).toBeLessThanOrEqual(step.x);

  await page.getByTestId('today-collapse').click();
  await expect(panel).toBeHidden();
  await expect.poll(widthOf).toBeGreaterThan(beside + 250);

  await page.reload();
  const show = page.getByTestId('today-expand');
  await expect(show).toBeVisible();
  await expect(panel).toBeHidden();
  await expect(page.getByTestId('bubble-g1')).toBeVisible();
  const back = await show.boundingBox();
  const wider = await field.boundingBox();
  if (!back || !wider) throw new Error('Nothing to measure');
  expect(back.x).toBeGreaterThanOrEqual(wider.x + wider.width);

  // Named like the panel it brings back, and it does so too.
  const named = page.getByTestId('today-show');
  await expect(named).toHaveText('Today (2)');
  await named.click();
  await expect(panel).toBeVisible();
  await expect(named).toHaveCount(0);
  await page.getByTestId('today-collapse').click();
  await show.click();
  await expect(panel).toBeVisible();
  await expect(show).toHaveCount(0);
  await expect.poll(widthOf).toBe(beside);
  await page.reload();
  await expect(panel).toBeVisible();
});

/** Where Today starts and how wide the bubbles' side is, on every frame. */
function watchSlide(page: Page, frames: number) {
  return page.evaluate(async (count) => {
    const find = (id: string) =>
      document.querySelector(`[data-testid="${id}"]`) as HTMLElement;
    const seen: { panel: number; arrow: number; bubble: number }[] = [];
    for (let i = 0; i < count; i++) {
      await new Promise(requestAnimationFrame);
      const arrow = document.querySelector(
        '[data-testid="today-collapse"], [data-testid="today-expand"]',
      ) as HTMLElement;
      seen.push({
        panel: find('taskboard-panel').getBoundingClientRect().x,
        arrow: arrow.getBoundingClientRect().x,
        bubble: find('bubble-g1').getBoundingClientRect().x,
      });
    }
    return seen;
  }, frames);
}

test('Today slides out with the goals beside it, out of reach, and keeps its folds', async ({
  page,
}) => {
  await seedToday(page);
  const panel = page.getByTestId('taskboard-panel');
  await page.getByTestId('if-time-toggle').click();
  await expect(page.getByTestId('task-b1')).toBeVisible();
  const canFocus = () =>
    page.evaluate(() => {
      const button = document.querySelector(
        '[data-testid="today-big-done"]',
      ) as HTMLElement;
      button.focus();
      return document.activeElement === button;
    });
  expect(await canFocus()).toBe(true);
  await page.waitForTimeout(600);

  const watching = watchSlide(page, 60);
  await page.getByTestId('today-collapse').click();
  await expect(panel).toHaveAttribute('inert');
  expect(await canFocus()).toBe(false);
  const seen = await watching;
  const first = seen[0];
  const last = seen.at(-1);
  if (!first || !last) throw new Error('Nothing seen');
  expect(last.panel - first.panel).toBeCloseTo(340, 0);
  for (const spot of seen) {
    // Every part is as far along as the panel.
    const done = (spot.panel - first.panel) / 340;
    const arrow = (spot.arrow - first.arrow) / (last.arrow - first.arrow);
    const bubble = (spot.bubble - first.bubble) / (last.bubble - first.bubble);
    expect(Math.abs(arrow - done)).toBeLessThan(0.02);
    expect(Math.abs(bubble - done)).toBeLessThan(0.02);
  }
  await expect(panel).toBeHidden();
  expect(await canFocus()).toBe(false);

  await page.getByTestId('today-expand').click();
  await expect(panel).toBeVisible();
  await expect(panel).not.toHaveAttribute('inert');
  await expect(page.getByTestId('task-b1')).toBeVisible();
  expect(await canFocus()).toBe(true);
});

test('Today turns around halfway from where it is', async ({ page }) => {
  await seedToday(page);
  const panel = page.getByTestId('taskboard-panel');
  await expect(panel).toBeVisible();
  await page.waitForTimeout(600);
  const start = (await panel.boundingBox())?.x ?? 0;
  // Pressed in the page, as the arrow is moving.
  const seen = await page.evaluate(async () => {
    const press = (id: string) =>
      (document.querySelector(`[data-testid="${id}"]`) as HTMLElement).click();
    const at = () =>
      document
        .querySelector('[data-testid="taskboard-panel"]')
        ?.getBoundingClientRect().x ?? 0;
    const spots = [at()];
    const from = at();
    press('today-collapse');
    while (at() < from + 100) await new Promise(requestAnimationFrame);
    spots.push(at());
    press('today-expand');
    const end = performance.now() + 900;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      spots.push(at());
    }
    return spots;
  });
  // It never got all the way out, nor jumped back in.
  expect(Math.max(...seen)).toBeLessThan(start + 330);
  expect(seen[2]).toBeGreaterThan(start + 60);
  expect(seen.at(-1)).toBeCloseTo(start, 0);
  await expect(panel).toBeVisible();
  await expect(panel).not.toHaveAttribute('inert');
});

test('a hidden Today does not slide out again on a reload', async ({
  page,
}) => {
  await seedToday(page);
  await page.getByTestId('today-collapse').click();
  await expect(page.getByTestId('taskboard-panel')).toBeHidden();
  await page.addInitScript(() => {
    const seen = new Set<string>();
    Object.assign(window, { seenToday: seen });
    const look = () => {
      const panel = document.querySelector('[data-testid="taskboard-panel"]');
      if (panel) {
        const { x } = panel.getBoundingClientRect();
        seen.add(`${getComputedStyle(panel).visibility} ${Math.round(x)}`);
      }
      requestAnimationFrame(look);
    };
    look();
  });
  await page.reload();
  await expect(page.getByTestId('bubble-g1')).toBeVisible();
  await page.waitForTimeout(700);
  const seen = await page.evaluate(() => [
    ...(window as unknown as { seenToday: Set<string> }).seenToday,
  ]);
  expect(seen).toEqual(['hidden 1280']);
});

test('a chosen focus step moves to the top and stays there', async ({
  page,
}) => {
  await seedToday(page);
  const big = page.getByTestId('today-big');
  await expect(big).toContainText('Write the intro');
  await page.getByTestId('task-focus-s2').click();
  await expect(big).toContainText('Pick a domain');
  await expect(page.getByTestId('task-s1')).toBeVisible();
  await expect(page.getByTestId('task-s2')).toHaveCount(0);
  await page.reload();
  await expect(big).toContainText('Pick a domain');
  await page.getByTestId('today-big-clear').click();
  await expect(big).toContainText('Write the intro');
});

test('undo brings a finished focus step back as the focus', async ({
  page,
}) => {
  await seedToday(page);
  const big = page.getByTestId('today-big');
  await page.getByTestId('task-focus-s2').click();
  await page.getByTestId('today-big-done').click();
  await expect(big).toContainText('Write the intro');
  await page.getByTestId('home-undo').click();
  await expect(big).toContainText('Pick a domain');
  await expect(page.getByTestId('today-big-clear')).toBeVisible();
});

test('a missed deadline shows a calm notice once', async ({ page }) => {
  // Still loading, the app could find the goal below before the reload, and
  // the notice only shows once.
  await expect(page.getByTestId('create-input')).toBeVisible();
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

test('dev tools switch between light and dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.getByTestId('dev-tools').click();
  const card = page.getByTestId('dev-tools-card');
  const light = 'rgb(255, 255, 255)';
  const dark = 'rgb(28, 28, 31)';
  await expect(card).toHaveCSS('background-color', light);
  // The card stays open, and the choice beats the device's.
  await page.getByTestId('dev-look-dark').click();
  await expect(card).toHaveCSS('background-color', dark);
  await page.getByTestId('dev-look-light').click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(card).toHaveCSS('background-color', light);
  await page.getByTestId('dev-look-system').click();
  await expect(card).toHaveCSS('background-color', dark);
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

async function deleteFromMenu(page: Page, id: string) {
  await page
    .getByTestId(`bubble-${id}`)
    .click({ button: 'right', force: true });
  await page.getByTestId('goal-menu-delete').click();
  await page.getByTestId('confirm-delete').click();
}

test('a deleted goal pops, then the others move in', async ({ page }) => {
  await seedToday(page);
  const pops = await countShown(page, 'pop-g1');
  await deleteFromMenu(page, 'g1');
  await expect.poll(pops).toBe(1);
  await expect(page.getByTestId('pop-g1')).toHaveCount(0);
  await expect(page.getByTestId('bubble-g1')).toHaveCount(0);

  // The last one pops too, before the empty screen shows.
  const lastPops = await countShown(page, 'pop-g2');
  await deleteFromMenu(page, 'g2');
  await expect.poll(lastPops).toBe(1);
  await expect(page.getByText('What do you want to pursue?')).toBeVisible();
  await expect(page.getByTestId('bubble-g2')).toHaveCount(0);
});

test('undo in the middle of a pop brings the goal back', async ({ page }) => {
  await seedToday(page);
  const bubble = page.getByTestId('bubble-g2');
  const before = await bubble.boundingBox();
  const pops = await countShown(page, 'pop-g2');
  await bubble.click({ modifiers: ['Shift'], force: true });
  await page.getByTestId('selection-delete').click();
  await page.getByTestId('selection-confirm-delete').click();
  await page.keyboard.press('u');
  expect(await pops()).toBe(1);
  await expect(page.getByTestId('pop-g2')).toHaveCount(0);
  await expect.poll(() => opacityOf(bubble)).toBe(1);
  // Past the time the pop would have ended.
  await page.waitForTimeout(900);
  expect(await opacityOf(bubble)).toBe(1);
  expect(await bubble.boundingBox()).toEqual(before);
  await bubble.click({ force: true });
  await expect(page.getByTestId('details-card')).toContainText('Read more');
});

test('a goal marked as done leaves without a pop', async ({ page }) => {
  await seedToday(page);
  const pops = await countShown(page, 'pop-g2');
  await page.keyboard.press('/');
  // Before it opens, letters are shortcuts.
  await expect(page.getByTestId('command-input')).toBeFocused();
  await page.keyboard.type('done @ read more');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('done-goals')).toBeVisible();
  await expect(page.getByTestId('bubble-g2')).toHaveCount(0);
  expect(await pops()).toBe(0);
});

test('finishing a step bursts into confetti once, but undoing does not', async ({
  page,
}) => {
  await seedToday(page);
  const bursts = await countShown(page, 'confetti');
  await page.getByTestId('task-finish-s2').click();
  await expect.poll(bursts).toBe(1);
  await expect(page.getByTestId('task-s2')).toHaveCount(0);
  await page.getByTestId('home-undo').click();
  await expect(page.getByTestId('task-s2')).toBeVisible();
  await expect(page.getByTestId('confetti')).toHaveCount(0);
  expect(await bursts()).toBe(1);

  await page.getByTestId('today-big-done').click();
  await expect.poll(bursts).toBe(2);
  await expect(page.getByTestId('today-big')).toContainText('Pick a domain');
  await page.keyboard.press('d');
  await expect.poll(bursts).toBe(3);
  await expect(page.getByTestId('confetti')).toHaveCount(0);

  // With Today hidden there is no check to burst from.
  await page.getByTestId('home-undo').click();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('taskboard-panel')).toBeHidden();
  await page.keyboard.press('d');
  await expect(page.getByTestId('home-toast')).toContainText('Pick a domain');
  expect(await bursts()).toBe(3);
});

test('with reduced motion nothing pops or bursts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedToday(page);
  const pops = await countShown(page, 'pop-g2');
  const bursts = await countShown(page, 'confetti');
  await page.getByTestId('task-finish-s2').click();
  await expect(page.getByTestId('home-toast')).toContainText('Finished.');
  await deleteFromMenu(page, 'g2');
  await expect(page.getByTestId('bubble-g2')).toHaveCount(0);
  expect(await pops()).toBe(0);
  expect(await bursts()).toBe(0);
});

test('the big step on Today takes on the next one without a gap', async ({
  page,
}) => {
  await seedToday(page);
  const text = page.getByTestId('today-big');
  const before = await text.textContent();
  // Once it has faded in with the page. Until that starts it is hidden, but
  // already at full opacity.
  await expect(text).toBeVisible();
  await expect(text.locator('..')).toHaveCSS('opacity', '1');
  // The lowest it is ever seen at, while the step moves on.
  const lowest = page.evaluate(async () => {
    let low = 1;
    const end = performance.now() + 1200;
    while (performance.now() < end) {
      let node = document.querySelector('[data-testid="today-big"]');
      let opacity = node ? 1 : 0;
      for (; node; node = node.parentElement) {
        opacity *= Number(getComputedStyle(node).opacity);
      }
      low = Math.min(low, opacity);
      await new Promise(requestAnimationFrame);
    }
    return low;
  });
  await page.getByTestId('today-big-done').click();
  expect(await lowest).toBe(1);
  expect(await text.textContent()).not.toBe(before);
});
