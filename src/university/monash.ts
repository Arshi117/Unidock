/** What is particular to Monash. A second university gets a file of its own. */

export const MOODLE_ORIGIN = 'https://learning.monash.edu';

/** Where the student signs in. Monash's older Moodle is another site. */
export const MOODLE_START = `${MOODLE_ORIGIN}/my/`;

/** Under this address Moodle gives out the files in its texts. */
export const MOODLE_FILES = `${MOODLE_ORIGIN}/pluginfile.php/`;

/**
 * Where Moodle sends the browser on to for a file: Monash's own part of a
 * storage service, which anybody can rent another part of. So only this one
 * address is allowed, and only after Moodle has named it.
 */
export const MOODLE_FILE_STORE = 'https://d25zr1xy094zys.cloudfront.net';

/**
 * Monash's part of Ed. Its interface is on the same site: `au.edstem.org`
 * refuses, and `edstem.org/au/api` is only a page (probe E2b).
 */
export const ED_ORIGIN = 'https://edstem.org';

/** Where the student signs in to Ed. */
export const ED_START = `${ED_ORIGIN}/au/`;

/** Under this name Ed's own page keeps the sign-in for Monash's region. */
export const ED_SIGN_IN = 'authToken:au';

/** Monash's region of Echo360, which keeps the recordings of lectures. */
export const ECHO_ORIGIN = 'https://echo360.net.au';
/** Monash's own address at Panopto, which keeps other videos of staff. */
export const PANOPTO_ORIGIN = 'https://monash.au.panopto.com';
/** YouTube's address for players on other pages. */
export const YOUTUBE_ORIGIN = 'https://www.youtube-nocookie.com';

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
