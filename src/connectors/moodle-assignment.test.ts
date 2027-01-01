import { expect, test } from 'vitest';
import { assignmentPage, essayWork } from './moodle.fixture';
import { readGradedAt } from './moodle-assignment';

const MELBOURNE = 'Australia/Melbourne';
const GRADED = {
  ...essayWork,
  mark: '62.50 / 80.00',
  gradedOn: 'Saturday, 14 November 2026, 10:00 AM',
};
const at = (html: string, zone: string | undefined = MELBOURNE) =>
  readGradedAt(html, 1011, zone);

test('the time beside "Graded on", and nothing else of the page', () => {
  const found = at(assignmentPage(GRADED));
  expect(found).toEqual({
    ok: true,
    value: { at: Date.parse('2026-11-13T23:00:00Z') },
  });
});

test('no time is made up when there is none, or none that can be read', () => {
  const none = { ok: true, value: {} };
  const { gradedOn: _, ...without } = GRADED;
  expect(at(assignmentPage(without))).toEqual(none);
  expect(at(assignmentPage(essayWork))).toEqual(none);
  for (const gradedOn of [
    'yesterday',
    'Sunday, 14 November 2026, 10:00 AM',
    '',
  ])
    expect(at(assignmentPage({ ...GRADED, gradedOn }))).toEqual(none);
  expect(readGradedAt(assignmentPage(GRADED), 1011, undefined)).toEqual(none);
});

test('the words of the teacher are not taken for Moodle’s', () => {
  const { gradedOn: _, ...without } = GRADED;
  const feedback = `<table><tbody><tr><th>Graded on</th><td>${GRADED.gradedOn}</td></tr></tbody></table>`;
  expect(at(assignmentPage({ ...without, feedback }))).toEqual({
    ok: true,
    value: {},
  });
});

test('another page is not read as an assignment without a time', () => {
  const changed = { ok: false, reason: 'changed' };
  expect(at('<html><body>Something else</body></html>')).toEqual(changed);
  expect(at(assignmentPage({ ...GRADED, cmid: 1012 }))).toEqual(changed);
  expect(at('')).toEqual(changed);
});
