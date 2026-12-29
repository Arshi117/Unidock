import { expect, test } from 'vitest';
import { read, unread } from '../core/reading';
import { gradesPage, type MadeUpActivity } from './moodle.fixture';
import { readMarks } from './moodle-grades';

const knots: MadeUpActivity = {
  unitId: 101,
  cmid: 1031,
  module: 'scorm',
  name: 'Knots 10',
};
const marks = (mark: string) => readMarks(gradesPage([{ ...knots, mark }]));

test('a mark above 0 is found for every kind, by the page it links to', () => {
  const page = gradesPage([
    { ...knots, mark: '80.00' },
    { ...knots, cmid: 5, module: 'assign', mark: '0.50' },
    { ...knots, cmid: 6, module: 'quiz' },
    { ...knots, cmid: 7, module: 'h5pactivity', mark: '3' },
  ]);
  expect(readMarks(page)).toEqual(read(new Set([1031, 5, 7])));
});

test.each([
  '100.00',
  '1,250.00',
  '85.00 %',
  '85.00 (HD)',
  '<i class="icon fa fa-check" title="Pass"></i>85.00',
  '<div class="d-flex"><div>85.00</div><div><div class="action-menu"><button>Cell actions</button><a href="#">View feedback</a></div></div></div>',
])('%s is a mark', (mark) => {
  expect(marks(mark)).toEqual(read(new Set([1031])));
});

test.each([
  '0.00',
  '0',
  '0.00 %',
  '-',
  '',
  '&nbsp;',
  'HD',
  'N',
  'Not satisfactory',
  'HD (85.00)',
  '-5.00',
  'Error',
  '1 of 2',
])('“%s” is no mark', (mark) => {
  expect(marks(mark)).toEqual(read(new Set()));
});

test('the column is found by its heading, wherever it stands', () => {
  const titles = {
    itemname: 'Grade item',
    weight: 'Calculated weight',
    grade: 'Grade',
    feedback: 'Feedback',
  };
  expect(
    readMarks(gradesPage([{ ...knots, mark: '9.00' }], { titles })),
  ).toEqual(read(new Set([1031])));
});

test('a unit without graded work has no marks', () => {
  expect(readMarks(gradesPage([]))).toEqual(read(new Set()));
});

test.each([
  ['without the table', '<html></html>'],
  [
    'in another language',
    gradesPage([knots], {
      titles: { itemname: 'Bewertungsaspekt', grade: 'Bewertung' },
    }),
  ],
  [
    'without the column of the marks',
    gradesPage([knots], {
      titles: { itemname: 'Grade item', feedback: 'Feedback' },
    }),
  ],
])('a page %s is “changed”, never “no marks”', (_, html) => {
  expect(readMarks(html)).toEqual(unread('changed'));
});
