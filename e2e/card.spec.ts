import { expect, type Page, test } from '@playwright/test';

import { countShown } from './count-shown';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

/** The Today list repeats steps beside the card on wide screens. */
const card = (page: Page) => page.getByTestId('details-card');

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

  const big = card(page).getByTestId('big-step');
  await expect(big).toContainText('Tune it');
  await big.getByTestId('big-step-done').click();
  await expect(big).toContainText('Learn a chord');
  await big.getByTestId('big-step-done').click();
  await expect(big).toHaveCount(0);
  await page.getByTestId('tab-history').click();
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

  // The month shows both on today's block, and reaches a step's details.
  await page.getByTestId('history-view-month').click();
  await expect(page.getByTestId('history-period-count')).toHaveText(
    '2 finished',
  );
  await expect(
    page.getByTestId('history-day-entries').getByTestId('history-entry'),
  ).toHaveCount(2);
  // Year opens the month that is tapped.
  await page.getByTestId('history-view-year').click();
  await page
    .getByTestId('history-year')
    .getByRole('button', { name: '2 finished' })
    .click();
  await expect(page.getByTestId('history-month')).toBeVisible();
  await page.getByTestId('history-view-day').click();

  await page.getByTestId('details-undo').click();
  await expect(entries).toHaveCount(1);
  await entries.first().click();
  await expect(page.getByTestId('step-panel')).toBeVisible();
  await page.getByTestId('step-panel-close').click();
  await page.getByTestId('tab-plan').click();
  await expect(big).toContainText('Learn a chord');
});

test('a typed day plans the step, and a step from today can be the focus', async ({
  page,
}) => {
  await openNewGoal(page, 'Research paper');
  const add = page.getByTestId('step-add-input');
  for (const text of ['Outline it today', 'Email the lab today']) {
    await add.fill(text);
    await add.press('Enter');
  }
  await add.fill('call mentor tomorrow');
  await expect(page.getByTestId('step-add-due')).toContainText('Tomorrow');
  await add.press('Enter');
  await expect(add).toBeFocused();
  const mentor = page
    .getByTestId('plan-week')
    .getByTestId('step-row')
    .filter({ hasText: 'call mentor' });
  await expect(mentor.getByTestId('step-due')).toHaveText('Tomorrow');

  const big = card(page).getByTestId('big-step');
  await expect(big).toContainText('Next step');
  await expect(big).toContainText('Outline it');
  await page.getByTestId('plan-today').getByTestId('step-focus').click();
  await expect(big).toContainText('Focus');
  await expect(big).toContainText('Email the lab');

  // Moving a step to another day, from its panel.
  await mentor.getByText('call mentor').click();
  await page.getByTestId('when-later').click();
  await page.getByTestId('step-panel-close').click();
  await expect(page.getByTestId('plan-later')).toContainText('call mentor');
  await expect(page.getByTestId('plan-week')).toHaveCount(0);

  await page.reload();
  await page
    .getByRole('button', { name: 'Research paper', exact: true })
    .click({ force: true });
  await expect(big).toContainText('Email the lab');
  await expect(page.getByTestId('plan-later')).toContainText('call mentor');
});

test('a long list of steps folds after three, and opens and folds again', async ({
  page,
}) => {
  await openNewGoal(page, 'Learn guitar');
  const add = page.getByTestId('step-add-input');
  const later = page.getByTestId('plan-later');
  const rows = later.getByTestId('step-row');
  const more = page.getByTestId('plan-more-later');
  // The first step becomes the big one on top, so it is in no list.
  const added = ['Tune it', 'One', 'Two', 'Three', 'Four', 'Five'];
  for (const [index, text] of added.entries()) {
    await add.fill(text);
    await add.press('Enter');
    await expect(add).toBeFocused();
    await expect(add).toHaveValue('');
    if (index === 3) await expect(more).toHaveCount(0);
    if (index === 4) await expect(more).toHaveText(/^See 1 more/);
  }
  await expect(rows).toHaveCount(3);
  await expect(more).toHaveText(/^See 2 more/);
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(more).toBeInViewport({ ratio: 1 });

  await more.click();
  await expect(rows).toHaveCount(5);
  await expect(more).toHaveText(/^Show less/);
  await expect(more).toHaveAttribute('aria-expanded', 'true');

  // It is still open after a look at another tab.
  await page.getByTestId('tab-notes').click();
  await page.getByTestId('tab-plan').click();
  await expect(rows).toHaveCount(5);

  await more.click();
  await expect(rows).toHaveCount(3);
  await expect(more).toHaveText(/^See 2 more/);
});

test('groups steps under a milestone and attaches a link from the step panel', async ({
  page,
}) => {
  await openNewGoal(page, 'Calabi-Yau ML');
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

  await card(page).getByText('Read the CICY paper').click({ button: 'right' });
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
  await expect(card(page).getByTestId('resource-badge')).toContainText('1');

  await page.getByTestId('details-back').click();
  await expect(page.getByTestId('milestone-status')).toContainText(
    'Milestone 1 of 1',
  );
  const big = card(page).getByTestId('big-step');
  await expect(big).toContainText('Learn the math');
  await expect(big.getByTestId('big-step-link')).toContainText(
    'arXiv 1708.07907',
  );
  await big.getByTestId('big-step-done').click();
  await expect(big).toContainText('Watch a lecture');
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('history-entry')).toContainText(
    'Learn the math',
  );

  await page.reload();
  await page
    .getByRole('button', { name: 'Calabi-Yau ML', exact: true })
    .click({ force: true });
  await expect(page.getByTestId('details-why')).toHaveValue(
    'Try real research',
  );
});

test('a step finished by mistake goes back to the plan from History', async ({
  page,
}) => {
  await openNewGoal(page, 'Learn guitar');
  const add = page.getByTestId('step-add-input');
  await add.fill('Tune it today');
  await add.press('Enter');
  const big = card(page).getByTestId('big-step');
  await expect(big).toContainText('Tune it');
  await big.getByTestId('big-step-done').click();
  await expect(big).toHaveCount(0);
  // Long after the Undo popup is gone.
  await page.reload();
  await page
    .getByRole('button', { name: 'Learn guitar', exact: true })
    .click({ force: true });
  await page.getByTestId('tab-history').click();
  const entry = page.getByTestId('history-entry');
  await entry.click();
  const notDone = page
    .getByTestId('step-panel')
    .getByRole('button', { name: 'Not done' });
  await notDone.click();
  await expect(entry).toHaveCount(0);
  await expect(page.getByTestId('today-big')).toContainText('Tune it');
  // That can be a mistake too.
  await page.getByTestId('details-undo').click();
  await expect(entry).toHaveCount(1);
  await entry.click();
  await notDone.click();
  await page.getByTestId('tab-plan').click();
  await expect(big).toContainText('Tune it');
  await expect(big).toContainText('Today');
});

test('finishing the last step asks what is next, and the goal can be done', async ({
  page,
}) => {
  await openNewGoal(page, 'Learn guitar');
  const add = page.getByTestId('step-add-input');
  await add.fill('Tune it');
  await add.press('Enter');
  await expect(page.getByTestId('goal-check')).toBeVisible();
  await card(page).getByTestId('big-step-done').click();
  await expect(page.getByTestId('goal-done-card')).toContainText(
    "What's next, or is it done?",
  );
  // Today asks too, among the steps for spare time.
  await page.getByTestId('details-close').click();
  await expect(card(page)).toHaveCount(0);
  await page.getByTestId('if-time-toggle').click();
  await page
    .getByTestId('if-time-unplanned')
    .getByRole('button', { name: /^What's next, or is it done\?/ })
    .click();
  await expect(page.getByTestId('goal-done-card')).toBeVisible();

  // Adding a step answers the question.
  await add.fill('Learn a chord');
  await add.press('Enter');
  await expect(page.getByTestId('goal-done-card')).toHaveCount(0);
  await card(page).getByTestId('big-step-done').click();

  const showers = await countShown(page, 'confetti-shower');
  await page.getByTestId('goal-done').click();
  await expect(card(page)).toContainText('Goal done');
  await expect.poll(showers).toBe(1);
  await page.getByTestId('details-close').click();
  await expect(card(page)).toHaveCount(0);
  const bubble = page.getByRole('button', {
    name: 'Learn guitar',
    exact: true,
  });
  await expect(bubble).toHaveCount(0);

  // Still there after a reload, and it can be opened again.
  await page.reload();
  await page.getByTestId('done-goals-toggle').click();
  await page.getByRole('button', { name: /^Learn guitar, done/ }).click();
  await page.getByTestId('goal-reopen').click();
  await page.getByTestId('details-close').click();
  await expect(card(page)).toHaveCount(0);
  await expect(bubble).toBeVisible();
  await expect(page.getByTestId('done-goals')).toHaveCount(0);
});

/** The middle of an element, and its width, once it has stopped moving. */
async function settled(page: Page, testID: string) {
  const place = async () => {
    const box = await page.getByTestId(testID).boundingBox();
    return box && { x: box.x + box.width / 2, width: box.width };
  };
  let last = await place();
  let before: typeof last;
  do {
    before = last;
    // Longer than the slow start of a move.
    await page.waitForTimeout(300);
    last = await place();
  } while (last?.x !== before?.x || last?.width !== before?.width);
  if (!last) throw new Error(`No ${testID}`);
  return last;
}

test('an open goal is centered beside Today, and glides when Today goes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openNewGoal(page, 'Learn guitar');
  const field = await settled(page, 'bubble-field');
  expect((await settled(page, 'details-card')).x).toBeCloseTo(field.x, 0);

  // At the narrowest width with Today there is still room around it.
  await page.setViewportSize({ width: 900, height: 800 });
  const narrow = await settled(page, 'details-card');
  const panel = await page.getByTestId('taskboard-panel').boundingBox();
  const right = narrow.x + narrow.width / 2;
  expect(narrow.x - narrow.width / 2).toBeGreaterThan(16);
  expect(right).toBeLessThan((panel?.x ?? 0) - 16);

  // Any narrower and Today is a page of its own.
  const seen = page.evaluate(async () => {
    const lefts = new Set<number>();
    const end = performance.now() + 1500;
    while (performance.now() < end) {
      const node = document.querySelector('[data-testid="details-card"]');
      const box = node?.getBoundingClientRect();
      if (box) lefts.add(Math.round(box.x + box.width / 2));
      await new Promise(requestAnimationFrame);
    }
    return lefts.size;
  });
  await page.setViewportSize({ width: 898, height: 800 });
  expect(await seen).toBeGreaterThan(5);
  expect((await settled(page, 'details-card')).x).toBeCloseTo(449, 0);
});

test('with Today hidden an open goal is centered in the window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByTestId('today-collapse').click();
  await openNewGoal(page, 'Learn guitar');
  expect((await settled(page, 'details-card')).x).toBeCloseTo(640, 0);
});

test('a bubble keeps its caption as it opens into a card and closes again', async ({
  page,
}) => {
  await page.evaluate(() => {
    const now = new Date().toISOString();
    const step = { createdAt: now, order: 0, due: now };
    localStorage.setItem(
      'juggle.goals.v1',
      JSON.stringify([
        {
          id: 'g1',
          text: 'Learn guitar',
          createdAt: now,
          deadline: null,
          tint: 'purple',
          pinned: true,
          steps: [
            { ...step, id: 's1', text: 'Tune it' },
            { ...step, id: 's2', text: 'Learn a chord', order: 1 },
          ],
        },
      ]),
    );
  });
  await page.reload();
  const bubble = page.getByTestId('bubble-g1');
  await expect(bubble).toHaveText('Learn guitarFocus · 0/2');

  /** Watches every frame of what `act` starts, while the card is small. */
  const watch = async (act: () => Promise<void>) => {
    const frames = page.evaluate(async () => {
      const find = (id: string) =>
        document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
      const shown = (node?: HTMLElement | null) =>
        node ? Number(getComputedStyle(node).opacity) : 0;
      const texts = new Set<string>();
      const end = performance.now() + 1500;
      while (performance.now() < end) {
        const circle = find('bubble-g1');
        const card = find('details-card');
        const face = find('details-face');
        const small =
          !card ||
          card.offsetWidth < 1.02 * (circle?.parentElement?.offsetWidth ?? 0);
        if (small) {
          // Either of the two is fully there at any time.
          if (shown(circle?.parentElement) === 1)
            texts.add(circle?.textContent ?? '');
          else if (shown(face) === 1) texts.add(face?.textContent ?? '');
          else texts.add('nothing');
        }
        await new Promise(requestAnimationFrame);
      }
      return [...texts];
    });
    await act();
    return frames;
  };

  expect(await watch(() => bubble.click())).toEqual([
    'Learn guitarFocus · 0/2',
  ]);
  // The card shrinks back into the bubble as it is by then.
  await card(page).getByTestId('big-step-done').click();
  await expect(page.getByTestId('details-face')).toHaveText(
    'Learn guitarFocus · 1/2',
  );
  expect(await watch(() => page.getByTestId('details-close').click())).toEqual([
    'Learn guitarFocus · 1/2',
  ]);
  await expect(card(page)).toHaveCount(0);
});

test('ticking a step in the card bursts into confetti, and can be taken back', async ({
  page,
}) => {
  await openNewGoal(page, 'Learn guitar');
  const add = page.getByTestId('step-add-input');
  for (const step of ['Tune it', 'Learn a chord', 'Play a song']) {
    await add.fill(step);
    await add.press('Enter');
  }
  const bursts = await countShown(page, 'confetti');
  const row = card(page)
    .getByTestId('step-row')
    .filter({ hasText: 'Learn a chord' });
  const check = row.getByTestId('step-check');
  await check.click();
  await check.click();
  await expect(check).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('confetti')).toHaveCount(0);
  await expect(row).toBeVisible();
  expect(await bursts()).toBe(1);

  await check.click();
  await expect(row).toHaveCount(0);
  await card(page).getByTestId('big-step-done').click();
  await expect(card(page).getByTestId('big-step')).toContainText('Play a song');
  expect(await bursts()).toBe(3);
  await expect(page.getByTestId('confetti')).toHaveCount(0);
});
