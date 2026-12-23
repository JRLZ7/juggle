import {
  describeDeadline,
  parseDeadline,
  shortDate,
  shortDeadline,
  whenFromParsed,
} from '@/goals/deadline-parse';

// Monday, Dec 21 2026, mid-morning.
const NOW = new Date(2026, 11, 21, 10, 30);

function day(text: string): string | null {
  const parsed = parseDeadline(text, NOW);
  return parsed ? shortDate(parsed.latest, NOW) : null;
}

describe('parseDeadline', () => {
  it.each([
    ['today', 'Mon Dec 21'],
    ['tomorrow', 'Tue Dec 22'],
    ['tmrw', 'Tue Dec 22'],
    ['in 3 days', 'Thu Dec 24'],
    ['10 days', 'Thu Dec 31'],
    ['in 2 weeks', 'Mon Jan 4'],
    ['a week', 'Mon Dec 28'],
    ['one week', 'Mon Dec 28'],
    ['a couple of weeks', 'Mon Jan 4'],
    ['in 1 month', 'Thu Jan 21'],
    ['3 months', 'Sun Mar 21'],
    ['friday', 'Fri Dec 25'],
    ['Fri', 'Fri Dec 25'],
    ['this friday', 'Fri Dec 25'],
    ['next friday', 'Fri Jan 1'],
    ['monday', 'Mon Dec 28'],
    ['thurs', 'Thu Dec 24'],
    ['end of month', 'Thu Dec 31'],
    ['end of the month', 'Thu Dec 31'],
    ['end of next month', 'Sun Jan 31'],
    ['mar 3', 'Wed Mar 3'],
    ['March 3rd', 'Wed Mar 3'],
    ['by mar 3', 'Wed Mar 3'],
    ['3 march', 'Wed Mar 3'],
    ['12/25', 'Fri Dec 25'],
    ['3/14', 'Sun Mar 14'],
  ])('reads "%s" as %s', (text, expected) => {
    expect(day(text)).toBe(expected);
  });

  it('rolls a date that has passed this year to next year', () => {
    const parsed = parseDeadline('dec 1', NOW);
    expect(parsed?.latest.getFullYear()).toBe(2027);
    expect(parsed?.latest.getMonth()).toBe(11);
    expect(parsed?.latest.getDate()).toBe(1);
    expect(parseDeadline('11/30', NOW)?.latest.getFullYear()).toBe(2027);
  });

  it('keeps today as this year', () => {
    expect(parseDeadline('dec 21', NOW)?.latest.getFullYear()).toBe(2026);
  });

  it('reads a range as an earliest and a latest day', () => {
    for (const text of ['2-3 weeks', '2 to 3 weeks', 'in 2-3 weeks']) {
      const parsed = parseDeadline(text, NOW);
      expect(parsed && shortDate(parsed.latest, NOW)).toBe('Mon Jan 11');
      expect(parsed?.earliest && shortDate(parsed.earliest, NOW)).toBe(
        'Mon Jan 4',
      );
    }
  });

  it('lasts until the end of the chosen day', () => {
    const parsed = parseDeadline('tomorrow', NOW);
    expect(parsed?.latest.getHours()).toBe(23);
  });

  it.each(['', 'soon', 'whenever', 'feb 30', '13/40', 'blah 3'])(
    'gives up on "%s"',
    (text) => {
      expect(parseDeadline(text, NOW)).toBeNull();
    },
  );
});

describe('describeDeadline', () => {
  it('says the day and how far it is', () => {
    const one = parseDeadline('next friday', NOW);
    expect(one && describeDeadline(one, NOW)).toBe('Fri Jan 1, in 11 days');
    const tomorrow = parseDeadline('tomorrow', NOW);
    expect(tomorrow && describeDeadline(tomorrow, NOW)).toBe(
      'Tue Dec 22, tomorrow',
    );
    const weeks = parseDeadline('3 weeks', NOW);
    expect(weeks && describeDeadline(weeks, NOW)).toBe(
      'Mon Jan 11, in 3 weeks',
    );
  });

  it('describes a range', () => {
    const range = parseDeadline('2-3 weeks', NOW);
    expect(range && describeDeadline(range, NOW)).toBe(
      'Mon Jan 4 to Mon Jan 11, in 3 weeks',
    );
  });
});

describe('shortDeadline', () => {
  it.each([
    ['next friday', 'Fri Jan 1'],
    ['2-3 weeks', 'Jan 4 to Jan 11'],
  ])('shortens %s to %s', (text, expected) => {
    const parsed = parseDeadline(text, NOW);
    expect(parsed && shortDeadline(parsed, NOW)).toBe(expected);
  });
});

describe('whenFromParsed', () => {
  it('saves a day, a range, or no deadline as strings', () => {
    expect(whenFromParsed(null)).toEqual({ deadline: null });
    expect(whenFromParsed(parseDeadline('mar 3', NOW))).toEqual({
      deadline: new Date(2027, 2, 3, 23, 59).toISOString(),
    });
    expect(whenFromParsed(parseDeadline('2-3 weeks', NOW))).toEqual({
      deadline: new Date(2027, 0, 11, 23, 59).toISOString(),
      deadlineEarliest: new Date(2027, 0, 4, 23, 59).toISOString(),
    });
  });
});
