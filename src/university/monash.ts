/** What is particular to Monash. A second university gets a file of its own. */

export const MOODLE_ORIGIN = 'https://learning.monash.edu';

/** Where the student signs in. Monash's older Moodle is another site. */
export const MOODLE_START = `${MOODLE_ORIGIN}/my/`;

/**
 * Monash's part of Ed. Its interface is on the same site: `au.edstem.org`
 * refuses, and `edstem.org/au/api` is only a page (probe E2b).
 */
export const ED_ORIGIN = 'https://edstem.org';

/** Where the student signs in to Ed. */
export const ED_START = `${ED_ORIGIN}/au/`;

/** Under this name Ed's own page keeps the sign-in for Monash's region. */
export const ED_SIGN_IN = 'authToken:au';

const UNIT_CODE = /(?<![A-Za-z0-9])[A-Z]{3}\d{4}(?!\d)/g;

/**
 * The unit code in a Moodle course's names, such as ABC1234 in
 * "ABC1234_S2_2026". A course for two units has both, "ABC1234/ABC5678".
 * Undefined when there is none (P-03).
 */
export function unitCode(...names: string[]): string | undefined {
  for (const name of names) {
    const codes = [...new Set(name.match(UNIT_CODE))];
    if (codes.length > 0) return codes.join('/');
  }
  return undefined;
}
