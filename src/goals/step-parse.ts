import { endOfDay, parseDeadline } from './deadline-parse';

export interface ParsedStep {
  /** The step without its day. */
  text: string;
  /** The day to do it, ISO, or null when none was typed. */
  due: string | null;
  /** The words that were read as the day, like "by fri". */
  phrase: string | null;
}

/** The longest day phrase looked for, like "by march 3 2027" or "in 2 weeks". */
const MAX_PHRASE_WORDS = 5;
const LEAD = /^(by|before|due|on|in|within|until|til|till)$/i;
/** Words before a day name that make it a plain word: "watch the sun". */
const PLAIN_BEFORE = /^(the|a|an|my|our|your|for|of|every|each|last)$/i;
/** "2 weeks", "a month": a length of time unless "in" comes first. */
const LENGTH =
  /^(?:\S+ ){0,3}(?:d|days?|w|wks?|weeks?|mos?|months?|y|yrs?|years?)$/i;
const NEXT = /^(?:next|this|end|the end|eo)/i;

/**
 * Reads the day at the end of a typed step: "call mentor fri" is
 * "call mentor", due Friday. Careful on purpose, since a wrong guess eats
 * words: a bare length of time ("rest for a week") stays part of the step.
 */
export function parseStep(raw: string, now: Date): ParsedStep {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  const none = { text: words.join(' '), due: null, phrase: null };
  // The longest phrase wins, so "by next fri" is not read as just "fri".
  // At least one word has to stay as the step.
  const most = Math.min(MAX_PHRASE_WORDS, words.length - 1);
  for (let count = most; count >= 1; count--) {
    const phrase = words.slice(-count);
    const lead = LEAD.test(phrase[0] ?? '');
    const body = (lead ? phrase.slice(1) : phrase).join(' ');
    if (!body) continue;
    const before = words[words.length - count - 1] ?? '';
    if (!lead && PLAIN_BEFORE.test(before)) continue;
    if (!lead && LENGTH.test(body) && !NEXT.test(body)) continue;
    const parsed = parseDeadline(body, now);
    if (!parsed) continue;
    return {
      text: words.slice(0, -count).join(' '),
      due: endOfDay(parsed.latest).toISOString(),
      phrase: phrase.join(' '),
    };
  }
  return none;
}
