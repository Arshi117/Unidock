/**
 * A point in time, in milliseconds since 1970. It has no time zone: the zone
 * is applied only on the screen (D-05, D-11).
 */
export type PointInTime = number & { readonly pointInTime: unique symbol };

/** Moodle writes points in time in seconds, and 0 for "not set". */
export function fromUnixSeconds(seconds: number): PointInTime | undefined {
  if (!Number.isSafeInteger(seconds) || seconds <= 0) return undefined;
  return (seconds * 1000) as PointInTime;
}

export const pointInTime = (milliseconds: number) =>
  milliseconds as PointInTime;

export type Month = Readonly<{ year: number; month: number }>;

/** The months from `before` months ago to `after` months ahead, in order. */
export function monthsAround(
  { year, month }: Month,
  before: number,
  after: number,
): Month[] {
  const now = year * 12 + (month - 1);
  return Array.from({ length: before + after + 1 }, (_, i) => {
    const n = now - before + i;
    return { year: Math.floor(n / 12), month: (n % 12) + 1 };
  });
}

/** A date and time as written on a page: what a clock and a calendar show. */
export type ClockTime = Readonly<{
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}>;

/** Whether the browser knows this name of a time zone. */
export function isZone(name: string): boolean {
  try {
    Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(name);
    return true;
  } catch {
    return false;
  }
}

/**
 * When the clocks in `zone` show this. Undefined for a date that does not
 * exist, such as 31 June. When clocks go back, one hour comes twice: then it is
 * the first, because a deadline read too early does no harm.
 */
export function atClockTime(
  time: ClockTime,
  zone: string,
): PointInTime | undefined {
  try {
    const { epochMilliseconds } = Temporal.PlainDateTime.from(time, {
      overflow: 'reject',
    }).toZonedDateTime(zone, { disambiguation: 'earlier' });
    return pointInTime(epochMilliseconds);
  } catch {
    return undefined;
  }
}

const onTheClock = (at: PointInTime, zone: string) =>
  Temporal.Instant.fromEpochMilliseconds(at)
    .toZonedDateTimeISO(zone)
    .toPlainDateTime()
    .round({ smallestUnit: 'minute', roundingMode: 'floor' });

/**
 * Whether two dates look the same on a page of Moodle, which writes no seconds
 * and does not say which of two equal hours it means when clocks go back.
 */
export function sameOnTheClock(
  a: PointInTime,
  b: PointInTime,
  zone: string,
): boolean {
  return onTheClock(a, zone).equals(onTheClock(b, zone));
}

/**
 * Whether clocks in the two zones ever differ in the year before and after
 * `around`. Names alone do not tell: Kuala Lumpur and Singapore agree.
 */
export function clocksDiffer(
  a: string,
  b: string,
  around: PointInTime,
): boolean {
  if (a === b) return false;
  const middle = Temporal.Instant.fromEpochMilliseconds(around);
  for (let week = -52; week <= 52; week += 1) {
    const then = middle.add({ hours: week * 7 * 24 });
    if (
      then.toZonedDateTimeISO(a).offsetNanoseconds !==
      then.toZonedDateTimeISO(b).offsetNanoseconds
    )
      return true;
  }
  return false;
}

const zoned = (at: PointInTime, zone: string) =>
  Temporal.Instant.fromEpochMilliseconds(at).toZonedDateTimeISO(zone);

/** What a calendar and a clock in `zone` show then. */
export function clockTime(at: PointInTime, zone: string): ClockTime {
  const { year, month, day, hour, minute } = zoned(at, zone);
  return { year, month, day, hour, minute };
}

/** How many calendar days after `now` it falls in `zone`: 1 is tomorrow. */
export const daysFrom = (now: PointInTime, at: PointInTime, zone: string) =>
  zoned(now, zone).toPlainDate().until(zoned(at, zone).toPlainDate()).days;

/** The same in weeks from Monday to Sunday: 0 is this week. */
export function weeksFrom(now: PointInTime, at: PointInTime, zone: string) {
  const monday = (time: PointInTime) => {
    const date = zoned(time, zone).toPlainDate();
    return date.subtract({ days: date.dayOfWeek - 1 });
  };
  return monday(now).until(monday(at)).days / 7;
}
