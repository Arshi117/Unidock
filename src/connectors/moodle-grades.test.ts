import { describe, expect, test } from 'vitest';
import type { GradeItem } from '../core/grades';
import { read, unread } from '../core/reading';
import {
  gradeIdOf,
  gradesPage,
  type MadeUpActivity,
  type MadeUpGradeGroup,
} from './moodle.fixture';
import { readGrades } from './moodle-grades';

const knots: MadeUpActivity = {
  unitId: 101,
  cmid: 1031,
  module: 'scorm',
  name: 'Knots 10',
};
const marked = (html: string) => {
  const page = readGrades(html);
  return page.ok ? page.value.marked : page;
};
const marks = (mark: string) => marked(gradesPage([{ ...knots, mark }]));

describe('which work has a mark above 0 (P-26)', () => {
  test('a mark is found for every kind, by the page it links to', () => {
    const page = gradesPage([
      { ...knots, mark: '80.00' },
      { ...knots, cmid: 5, module: 'assign', mark: '0.50' },
      { ...knots, cmid: 6, module: 'quiz' },
      { ...knots, cmid: 7, module: 'h5pactivity', mark: '3' },
    ]);
    expect(marked(page)).toEqual(new Set([1031, 5, 7]));
  });

  test.each([
    '100.00',
    '1,250.00',
    '85.00 %',
    '85.00 (HD)',
    '<i class="icon fa fa-check" title="Pass"></i>85.00',
    '<div class="d-flex"><div>85.00</div><div><div class="action-menu"><button>Cell actions</button><a href="#">View feedback</a></div></div></div>',
  ])('%s is a mark', (mark) => {
    expect(marks(mark)).toEqual(new Set([1031]));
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
    expect(marks(mark)).toEqual(new Set());
  });

  test('without the signs that say which line is which, it is still found', () => {
    const page = gradesPage([{ ...knots, mark: '9.00' }]).replaceAll(
      / (id|headers)="(row|cat)_[^"]*"/g,
      '',
    );
    expect(readGrades(page)).toEqual(read({ marked: new Set([1031]) }));
  });
});

describe('every line of the page (P-23)', () => {
  const items = (
    activities: MadeUpActivity[],
    look: Parameters<typeof gradesPage>[1] = {},
  ): readonly GradeItem[] | undefined => {
    const page = readGrades(gradesPage(activities, look));
    return page.ok ? page.value.items : undefined;
  };
  const only = (more: Partial<MadeUpActivity>) =>
    items([{ ...knots, ...more }])?.[0];

  test('it has its mark, its highest mark, its feedback and the way to its page', () => {
    expect(
      only({
        mark: '7.50',
        range: '0&ndash;10',
        feedback: '<div class="text_to_html"><p>Well <b>tied</b></p></div>',
      }),
    ).toEqual({
      id: gradeIdOf(1031),
      name: 'Knots 10',
      module: 'scorm',
      cmid: 1031,
      mark: '7.50',
      points: 7.5,
      max: 10,
      feedback: '<div class="text_to_html"><p>Well <b>tied</b></p></div>',
    });
  });

  test('0 is a mark, and none is none', () => {
    expect(only({ mark: '0.00' })).toMatchObject({ mark: '0.00', points: 0 });
    for (const mark of ['-', '', '&nbsp;'])
      expect(only({ mark })).not.toHaveProperty('mark');
  });

  test.each([
    ['Satisfactory', { mark: 'Satisfactory' }],
    ['HD', { mark: 'HD' }],
    ['HD (85.00)', { mark: 'HD (85.00)' }],
    ['85.00 (HD)', { mark: '85.00 (HD)', points: 85 }],
    ['1,250.00', { mark: '1,250.00', points: 1250 }],
    ['50.00 %', { mark: '50.00 %', points: 20 }],
  ])('“%s” is kept as Moodle writes it', (mark, says) => {
    const { points, ...rest } = only({ mark, range: '0&ndash;40' }) ?? {};
    expect({ ...rest, ...(points === undefined ? {} : { points }) }).toEqual({
      id: gradeIdOf(1031),
      name: 'Knots 10',
      module: 'scorm',
      cmid: 1031,
      max: 40,
      ...says,
    });
  });

  test('without a highest mark there is none, and a percentage is not in points', () => {
    for (const range of ['', 'Not yet&ndash;Satisfactory', '&nbsp;'])
      expect(only({ mark: '50.00 %', range })).toEqual({
        id: gradeIdOf(1031),
        name: 'Knots 10',
        module: 'scorm',
        cmid: 1031,
        mark: '50.00 %',
      });
  });

  test('an error, or the time of the submission in its place, is no mark', () => {
    for (const sign of ['gradingerror', 'datesubmitted']) {
      const page = gradesPage([{ ...knots, mark: 'Made up 9:00' }]).replace(
        'itemcenter column-grade',
        `itemcenter ${sign} column-grade`,
      );
      const found = readGrades(page);
      expect(found.ok && found.value.items?.[0]).not.toHaveProperty('mark');
    }
  });

  test('a line without a link stands there too, and one without cells does not', () => {
    const found = items([
      { ...knots, name: 'Taking part', noLink: true, mark: '4.00' },
      { ...knots, cmid: 5, noCells: true },
    ]);
    expect(found).toEqual([
      {
        id: gradeIdOf(1031),
        name: 'Taking part',
        mark: '4.00',
        points: 4,
        max: 100,
      },
    ]);
  });

  test('each belongs to the teacher’s group it stands in directly, never to the unit', () => {
    const groups: MadeUpGradeGroup[] = [
      { id: 20, name: 'Labs &amp; field work' },
      { id: 21, name: 'Online', inside: 20, total: false },
      { id: 22, name: 'Later' },
    ];
    const found = items(
      [
        knots,
        { ...knots, cmid: 5, name: 'Lab 1', gradeGroup: 20 },
        { ...knots, cmid: 6, name: 'Check 1', gradeGroup: 21 },
      ],
      { groups },
    );
    expect(found?.map(({ name, group }) => [name, group])).toEqual([
      ['Knots 10', undefined],
      ['Lab 1', { id: 20, name: 'Labs & field work' }],
      ['Check 1', { id: 21, name: 'Online' }],
    ]);
  });

  test('Moodle’s own totals are no items', () => {
    expect(items([], { groups: [{ id: 20, name: 'Labs' }] })).toEqual([]);
  });

  test('a menu beside the mark is no part of it', () => {
    const mark =
      '<div class="d-flex"><div>85.00</div><div class="action-menu"><button>Cell actions</button></div></div>';
    expect(only({ mark })).toMatchObject({ mark: '85.00', points: 85 });
  });

  test('other columns change nothing, and nothing of them is kept', () => {
    const titles = {
      itemname: 'Grade item',
      weight: 'Calculated weight',
      grade: 'Grade',
      range: 'Range',
      rank: 'Rank',
      average: 'Average',
      feedback: 'Feedback',
    };
    const all = [{ ...knots, mark: '9.00', feedback: 'Good' }];
    expect(items(all, { titles })).toEqual(items(all));
    const { range: _, feedback: __, ...few } = titles;
    expect(items(all, { titles: few })).toEqual([
      {
        id: gradeIdOf(1031),
        name: 'Knots 10',
        module: 'scorm',
        cmid: 1031,
        mark: '9.00',
        points: 9,
      },
    ]);
  });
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
  expect(readGrades(html)).toEqual(unread('changed'));
});
