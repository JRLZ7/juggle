import { type AiAsk, addressFor, isAiPlace, messageFor } from '@/ai/ask';

test('fills in the message, whatever the goal is called', () => {
  const ask: AiAsk = { kind: 'refine', goal: 'R&D #1 = 50%?' };
  const url = new URL(addressFor('claude', messageFor(ask)));
  expect(url.origin + url.pathname).toBe('https://claude.ai/new');
  expect([...url.searchParams]).toEqual([
    ['q', 'Refine my goal "R&D #1 = 50%?" with Juggle.'],
  ]);
  expect(url.hash).toBe('');
});

test('only opens the places it knows', () => {
  expect(isAiPlace('chatgpt')).toBe(true);
  for (const other of ['javascript:', 'toString', null, 3])
    expect(isAiPlace(other)).toBe(false);
});
