/** Something to get help with from the person's own AI app. */
export type AiAsk =
  { kind: 'setup' | 'plan' | 'check-in' } | { kind: 'refine'; goal: string };

/**
 * What the person sends. Plain words, since each AI app has its own meaning
 * for a "/"; the service matches them with its playbooks.
 */
export function messageFor(ask: AiAsk): string {
  switch (ask.kind) {
    case 'setup':
      return 'Set up my goals with Juggle.';
    case 'plan':
      return 'Plan my week with Juggle.';
    case 'check-in':
      return 'Do a check-in on my goals with Juggle.';
    case 'refine':
      return `Refine my goal "${ask.goal}" with Juggle.`;
  }
}

/** Where a message can open, ready to send. */
export const AI_PLACES = {
  'claude-app': {
    name: 'Claude app',
    address: 'claude://claude.ai/new?q=',
  },
  claude: { name: 'Claude', address: 'https://claude.ai/new?q=' },
  chatgpt: { name: 'ChatGPT', address: 'https://chatgpt.com/?q=' },
} as const;
export type AiPlace = keyof typeof AI_PLACES;

export const isAiPlace = (value: unknown): value is AiPlace =>
  typeof value === 'string' && Object.hasOwn(AI_PLACES, value);

export const addressFor = (place: AiPlace, message: string) =>
  AI_PLACES[place].address + encodeURIComponent(message);
