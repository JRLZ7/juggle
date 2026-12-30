/**
 * Reads a typed deadline like "next friday", "mar 3" or "2-3 weeks" into
 * dates. Everything runs on-device; anything it cannot read returns null so
 * the screen can show a hint instead of guessing.
 */

import type { GoalWhen } from './goals';

export interface ParsedDeadline {
  /** The deadline itself: the last day that still counts. */
  latest: Date;
  /** For a range like "2-3 weeks", the day to aim for. */
  earliest?: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  couple: 2,
  few: 3,
};

/** The end of the given day, so a deadline "on" a day lasts all day. */
export function endOfDay(date: Date): Date {
  const result = new Date(date.getTime());
  result.setHours(23, 59, 0, 0);
  return result;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setDate(result.getDate() + days);
  return result;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const last = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0,
  ).getDate();
  result.setDate(Math.min(day, last));
  return result;
}

function weekdayIndex(word: string): number {
  if (word.length < 3) return -1;
  // "fri", "friday", and plurals or short forms like "tues", "thurs", "weds".
  const stem = word.endsWith('s') ? word.slice(0, -1) : word;
  return WEEKDAYS.findIndex(
    (day) => day.startsWith(word) || (stem.length >= 3 && day.startsWith(stem)),
  );
}

function monthIndex(word: string): number {
  if (word.length < 3) return -1;
  const clean = word.replace(/\.$/, '');
  return MONTHS.findIndex((month) => month.startsWith(clean));
}

function amount(word: string): number | null {
  if (/^\d+(\.\d+)?$/.test(word)) return Number(word);
  return NUMBER_WORDS[word] ?? null;
}

function shift(now: Date, value: number, unit: string): Date | null {
  if (unit.startsWith('d')) return addDays(now, Math.round(value));
  if (unit.startsWith('w')) return addDays(now, Math.round(value * 7));
  if (unit.startsWith('mo')) return addMonths(now, Math.round(value));
  if (unit.startsWith('y')) return addMonths(now, Math.round(value * 12));
  return null;
}

/**
 * A calendar date this year, or next year once it has passed. Invalid dates
 * like Feb 30 give null.
 */
function calendarDate(
  now: Date,
  month: number,
  day: number,
  year?: number,
): Date | null {
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  const pick = (y: number) => {
    const date = new Date(y, month, day, 23, 59, 0, 0);
    return date.getMonth() === month ? date : null;
  };
  if (year !== undefined) return pick(year < 100 ? 2000 + year : year);
  const thisYear = pick(now.getFullYear());
  if (thisYear && thisYear.getTime() >= startOfDay(now).getTime()) {
    return thisYear;
  }
  return pick(now.getFullYear() + 1);
}

export function startOfDay(date: Date): Date {
  const result = new Date(date.getTime());
  result.setHours(0, 0, 0, 0);
  return result;
}

const UNIT = '(days?|d|weeks?|wks?|w|months?|mos?|years?|yrs?|y)';

export function parseDeadline(raw: string, now: Date): ParsedDeadline | null {
  const text = raw
    .toLowerCase()
    .replace(/[,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(by|before|due|on|within|in|until|til|till)\s+/, '')
    .replace(/^(about|around|roughly|like)\s+/, '');
  if (!text) return null;

  const single = (date: Date | null): ParsedDeadline | null =>
    date ? { latest: endOfDay(date) } : null;

  if (text === 'today' || text === 'tonight' || text === 'eod') {
    return single(now);
  }
  if (/^(tomorrow|tmrw?|tmr)$/.test(text)) return single(addDays(now, 1));
  if (text === 'next week') return single(addDays(now, 7));
  if (text === 'next month') return single(addMonths(now, 1));
  if (text === 'next year') return single(addMonths(now, 12));

  // End of the week / month / year.
  const end = text.match(
    /^(?:the )?end of (?:the |this )?(next )?(week|month|year)$|^eo(w|m|y)$/,
  );
  if (end) {
    const next = Boolean(end[1]);
    const unit = end[2] ?? { w: 'week', m: 'month', y: 'year' }[end[3] ?? ''];
    if (unit === 'week') {
      const days = (7 - now.getDay()) % 7;
      return single(addDays(now, days + (next ? 7 : 0)));
    }
    if (unit === 'month') {
      const month = now.getMonth() + (next ? 1 : 0);
      return single(new Date(now.getFullYear(), month + 1, 0));
    }
    return single(new Date(now.getFullYear() + (next ? 1 : 0), 11, 31));
  }
  if (/^(this )?weekend$/.test(text)) {
    const days = (7 - now.getDay()) % 7;
    return single(addDays(now, days));
  }

  // Ranges: "2-3 weeks", "2 to 3 weeks", "2 or 3 weeks".
  const range = text.match(
    new RegExp(`^(\\w+)\\s*(?:-|–|to|or)\\s*(\\w+) ${UNIT}$`),
  );
  if (range) {
    const low = amount(range[1] ?? '');
    const high = amount(range[2] ?? '');
    const unit = range[3] ?? '';
    if (low !== null && high !== null && low > 0 && high > 0) {
      const [a, b] = low <= high ? [low, high] : [high, low];
      const earliest = shift(now, a, unit);
      const latest = shift(now, b, unit);
      if (earliest && latest) {
        if (a === b) return { latest: endOfDay(latest) };
        return { latest: endOfDay(latest), earliest: endOfDay(earliest) };
      }
    }
  }

  // "3 weeks", "a week", "a couple of weeks", "10d".
  const span = text.match(
    new RegExp(`^(?:a )?(\\w+(?:\\.\\d+)?)(?: of)? ?${UNIT}(?: from now)?$`),
  );
  if (span) {
    const value = amount(span[1] ?? '');
    if (value !== null && value > 0) {
      return single(shift(now, value, span[2] ?? ''));
    }
  }
  if (/^(week|month|year)$/.test(text)) return single(shift(now, 1, text));

  // Weekdays: "fri", "friday", "this friday", "next friday".
  const weekday = text.match(/^(this |next |coming )?([a-z]+)$/);
  if (weekday) {
    const index = weekdayIndex(weekday[2] ?? '');
    if (index >= 0) {
      let days = (index - now.getDay() + 7) % 7;
      if (days === 0) days = 7;
      if (weekday[1] === 'next ') days += 7;
      return single(addDays(now, days));
    }
  }

  // "mar 3", "march 3rd", "march 3 2027".
  const monthFirst = text.match(
    /^([a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?(?: (\d{2,4}))?$/,
  );
  if (monthFirst) {
    const month = monthIndex(monthFirst[1] ?? '');
    if (month >= 0) {
      const year = monthFirst[3] ? Number(monthFirst[3]) : undefined;
      return single(
        calendarDate(now, month, Number(monthFirst[2]), year ?? undefined),
      );
    }
  }
  // "3 march", "3rd of march".
  const dayFirst = text.match(
    /^(\d{1,2})(?:st|nd|rd|th)?(?: of)? ([a-z]+)\.?(?: (\d{2,4}))?$/,
  );
  if (dayFirst) {
    const month = monthIndex(dayFirst[2] ?? '');
    if (month >= 0) {
      const year = dayFirst[3] ? Number(dayFirst[3]) : undefined;
      return single(calendarDate(now, month, Number(dayFirst[1]), year));
    }
  }

  // "2027-03-03".
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    return single(
      calendarDate(now, Number(iso[2]) - 1, Number(iso[3]), Number(iso[1])),
    );
  }
  // "3/14", "3/14/27".
  const slash = text.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (slash) {
    const year = slash[3] ? Number(slash[3]) : undefined;
    return single(
      calendarDate(now, Number(slash[1]) - 1, Number(slash[2]), year),
    );
  }

  return null;
}

/** Whole days from today to the given day, by the calendar. */
export function daysUntil(date: Date, now: Date): number {
  return Math.round(
    (startOfDay(date).getTime() - startOfDay(now).getTime()) / DAY_MS,
  );
}

/** "Fri Jan 1", with the year added when it is not this year. */
export function shortDate(date: Date, now: Date, weekday = true): string {
  const base = `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}`;
  const year =
    date.getFullYear() !== now.getFullYear() && daysUntil(date, now) > 180
      ? `, ${date.getFullYear()}`
      : '';
  return weekday
    ? `${WEEKDAY_SHORT[date.getDay()]} ${base}${year}`
    : base + year;
}

/** "in 11 days", "in 3 weeks", "in about 2 months". */
export function howFar(date: Date, now: Date): string {
  const days = daysUntil(date, now);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 14) return `in ${days} days`;
  if (days < 60) {
    const weeks = days / 7;
    return Number.isInteger(weeks)
      ? `in ${weeks} weeks`
      : `in about ${Math.round(weeks)} weeks`;
  }
  const months = Math.round(days / 30.44);
  return `in about ${months} months`;
}

/** What the suggestion pill says for a parsed deadline. */
export function describeDeadline(parsed: ParsedDeadline, now: Date): string {
  if (parsed.earliest) {
    return `${shortDate(parsed.earliest, now)} to ${shortDate(
      parsed.latest,
      now,
    )}, ${howFar(parsed.latest, now)}`;
  }
  return `${shortDate(parsed.latest, now)}, ${howFar(parsed.latest, now)}`;
}

/** A short form for tight spots: "Fri Jan 9" or "Jan 6 to Jan 13". */
export function shortDeadline(parsed: ParsedDeadline, now: Date): string {
  if (!parsed.earliest) return shortDate(parsed.latest, now);
  const from = shortDate(parsed.earliest, now, false);
  return `${from} to ${shortDate(parsed.latest, now, false)}`;
}

/** A parsed deadline as a goal saves it; null means no deadline. */
export function whenFromParsed(parsed: ParsedDeadline | null): GoalWhen {
  if (!parsed) return { deadline: null };
  const when: GoalWhen = { deadline: parsed.latest.toISOString() };
  if (parsed.earliest) when.deadlineEarliest = parsed.earliest.toISOString();
  return when;
}
