import type { Page } from '@playwright/test';

/**
 * Counts elements with a test id as they are added, so ones that are gone
 * within a second are not missed. Call it again after a reload.
 */
export async function countShown(page: Page, testId: string) {
  const key = `shown:${testId}`;
  await page.evaluate(
    ([name, id]) => {
      const counts = window as unknown as Record<string, number>;
      counts[name] = 0;
      const selector = `[data-testid="${id}"]`;
      // One that only moves in the page is added again, but counts once.
      const seen = new Set<Element>();
      new MutationObserver((changes) => {
        for (const { addedNodes } of changes) {
          for (const node of addedNodes) {
            if (!(node instanceof Element)) continue;
            for (const found of [node, ...node.querySelectorAll(selector)]) {
              if (found.matches(selector)) seen.add(found);
            }
          }
        }
        counts[name] = seen.size;
      }).observe(document.body, { childList: true, subtree: true });
    },
    [key, testId] as const,
  );
  return () =>
    page.evaluate(
      (name) => (window as unknown as Record<string, number>)[name],
      key,
    );
}
