/**
 * Days as AI apps write them ("2027-01-14"), in the person's time zone: the
 * service itself runs somewhere else.
 */

/** Falls back to UTC for a zone this machine does not know. */
export function knownZone(zone: string): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}

function partsIn(date: Date, zone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: zone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(date);
  return Object.fromEntries(
    parts.map(({ type, value }) => [type, Number(value)]),
  );
}

/** The day a moment falls on there, or null for an unreadable one. */
export function dayIn(iso: string | null | undefined, zone: string) {
  const date = new Date(iso ?? '');
  if (Number.isNaN(date.getTime())) return null;
  const { year, month, day } = partsIn(date, zone);
  const two = (value = 0) => `${value}`.padStart(2, '0');
  return `${year}-${two(month)}-${two(day)}`;
}

/** Which day of the week that is, like "Monday". */
export const weekdayIn = (date: Date, zone: string) =>
  date.toLocaleDateString('en', { timeZone: zone, weekday: 'long' });

/** A time of day there, as a moment (ISO). */
function momentIn(day: string, hour: number, minute: number, zone: string) {
  const wanted = Date.parse(
    `${day}T${`${hour}`.padStart(2, '0')}:${`${minute}`.padStart(2, '0')}:00Z`,
  );
  // The clock there is off from UTC by an amount that depends on the moment,
  // so the second round settles days on which the clocks change.
  let moment = wanted;
  for (let round = 0; round < 2; round++) {
    const at = partsIn(new Date(moment), zone);
    const shown = Date.UTC(
      at.year ?? 0,
      (at.month ?? 1) - 1,
      at.day,
      at.hour,
      at.minute,
    );
    moment += wanted - shown;
  }
  return new Date(moment).toISOString();
}

/** A day's last minute, which is how the app saves days to do things by. */
export const endOfDayIn = (day: string, zone: string) =>
  momentIn(day, 23, 59, zone);

export const noonIn = (day: string, zone: string) => momentIn(day, 12, 0, zone);
