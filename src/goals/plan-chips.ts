/**
 * Small plan chips read from a goal's notes: when, what time, where, and
 * what might get in the way. They are worked out on-device each time and
 * never stored; only the ones the person hides are remembered.
 */

export type ChipKind = 'day' | 'time' | 'place' | 'obstacle';

export interface PlanChip {
  kind: ChipKind;
  label: string;
  /** Stable key, used to remember hidden chips. */
  key: string;
}

const PLACES = [
  'library',
  'cafe',
  'café',
  'gym',
  'home',
  'school',
  'dorm',
  'office',
];

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function planChips(
  notes: string,
  hidden: readonly string[] = [],
): PlanChip[] {
  const text = notes.toLowerCase();
  const chips: PlanChip[] = [];
  const add = (kind: ChipKind, label: string) => {
    const key = `${kind}:${label.toLowerCase()}`;
    if (chips.some((chip) => chip.key === key)) return;
    chips.push({ kind, label, key });
  };

  const day = text.match(
    /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend)s?\b(?:\s+(morning|afternoon|evening|night))?/,
  );
  if (day?.[1]) {
    add('day', capitalize([day[1], day[2]].filter(Boolean).join(' ')));
  } else {
    const part = text.match(
      /\b(tonight|tomorrow(?: (?:morning|afternoon|evening|night))?)\b/,
    );
    if (part?.[1]) add('day', capitalize(part[1]));
  }

  const time = text.match(/\b(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/);
  if (time?.[1]) {
    add('time', `${time[1]}${time[2] ? `:${time[2]}` : ''}${time[3]}`);
  }

  const place = text.match(
    new RegExp(
      `\\b(?:at|in)\\s+(?:the\\s+|my\\s+|a\\s+)?(${PLACES.join('|')})(?![a-z])`,
    ),
  );
  if (place?.[1]) {
    add('place', capitalize(place[1] === 'café' ? 'cafe' : place[1]));
  }

  const obstacle = text.match(
    /\b((?:might|worried|hard|tired|busy|if i)\b[^.,;!?\n]*)/,
  );
  if (obstacle?.[1]) {
    let phrase = obstacle[1].trim();
    if (phrase.length > 40) {
      phrase = `${phrase.slice(0, 38).replace(/\s+\S*$/, '')}...`;
    }
    // Keep "I" a capital letter.
    add('obstacle', capitalize(phrase.replace(/\bi\b/g, 'I')));
  }

  return chips.filter((chip) => !hidden.includes(chip.key));
}
