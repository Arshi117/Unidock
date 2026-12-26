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
