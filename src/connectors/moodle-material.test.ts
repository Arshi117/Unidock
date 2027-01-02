import { describe, expect, test } from 'vitest';
import { read, unread } from '../core/reading';
import { itemPage, type MadeUpActivity, weekPage } from './moodle.fixture';
import { readFolderPage, readTextPage, readWeek } from './moodle-material';

const item = (
  cmid: number,
  module: string,
  more: Partial<MadeUpActivity> = {},
): MadeUpActivity => ({
  unitId: 101,
  cmid,
  module,
  name: `Item ${cmid}`,
  ...more,
});
const partsOf = (...items: MadeUpActivity[]) => {
  const found = readWeek(weekPage(1, items), 1);
  return found.ok ? found.value.parts : found.reason;
};

describe('the page of a week', () => {
  test('gives the text between the items, and that of its sections', () => {
    const html = weekPage(
      1,
      [
        item(11, 'label', { inWeek: '<p>Before the lab</p>' }),
        item(12, 'cms', { inWeek: '<h3>Tides</h3>', section: 2 }),
        item(13, 'quiz', { inWeek: '<p>Ten questions</p>' }),
        item(14, 'page'),
      ],
      [
        { unitId: 101, number: 1, summary: '<p>This week</p>' },
        { unitId: 101, number: 2, page: 1 },
      ],
    );
    const found = readWeek(html, 1);
    const inside = (text: string) => `<div class="no-overflow">${text}</div>`;
    expect(found).toEqual(
      read({
        parts: {
          'moodle:11': { way: 'none', html: inside('<p>Before the lab</p>') },
          'moodle:12': { way: 'none', html: inside('<h3>Tides</h3>') },
          'moodle:13': { way: 'none', html: inside('<p>Ten questions</p>') },
          'moodle:14': { way: 'none' },
        },
        texts: { 1: '<p>This week</p>' },
      }),
    );
  });

  test('one that Moodle shows with nothing in it has an empty text, any other without a text has none', () => {
    const html = weekPage(1, [
      item(11, 'cms', { isBlank: true }),
      item(12, 'cms'),
    ]);
    const parts = (text: string) => {
      const found = readWeek(text, 1);
      return found.ok && found.value.parts;
    };
    expect(parts(html)).toEqual({
      'moodle:11': { way: 'none', html: '' },
      'moodle:12': { way: 'none' },
    });
    // Anything in it that is not known, or no such place at all: not read.
    const grid = '<div class="activity-grid noname-grid">';
    for (const other of [
      html.replace(grid, `${grid}<div class="new"></div>`),
      html.replace(grid, `${grid}Words`),
      html.replace(grid, '<div class="other">'),
    ])
      expect(parts(other)).toEqual({
        'moodle:11': { way: 'none' },
        'moodle:12': { way: 'none' },
      });
  });

  test('says how each item is completed, and “unknown” when that is not sure', () => {
    expect(
      partsOf(
        item(11, 'page'),
        item(12, 'page', { way: 'manual' }),
        item(13, 'page', { way: 'viewing' }),
        item(14, 'page', { way: 'strange' }),
      ),
    ).toEqual({
      'moodle:11': { way: 'none' },
      'moodle:12': { way: 'manual' },
      'moodle:13': { way: 'viewing' },
      'moodle:14': { way: 'unknown' },
    });
  });

  test('a condition in another language, or beside the button, is never taken for manual', () => {
    const html = weekPage(1, [item(13, 'page', { way: 'viewing' })]);
    const way = (text: string) => {
      const found = readWeek(text, 1);
      return found.ok && found.value.parts['moodle:13']?.way;
    };
    expect(way(html.replace('<span>View</span>', '<span>Lihat</span>'))).toBe(
      'unknown',
    );
    const both = html.replace(
      '<button>To do',
      '<button data-action="toggle-manual-completion">To do',
    );
    expect(way(both)).toBe('viewing');
  });

  test('what a teacher wrote cannot pass for a sign of Moodle', () => {
    const forged =
      '<ul><li data-for="cmitem" data-id="99"></li></ul><button data-action="toggle-manual-completion"></button><div class="summarytext">x</div>';
    const parts = partsOf(item(11, 'label', { inWeek: forged }));
    expect(Object.keys(parts)).toEqual(['moodle:11']);
    expect(parts).toMatchObject({ 'moodle:11': { way: 'none' } });
  });

  test('a folder that lies open there gives its files, not a text', () => {
    expect(
      partsOf(
        item(11, 'folder', {
          isOpenThere: true,
          files: ['a.pdf', 'b/c d.txt'],
        }),
      ),
    ).toMatchObject({
      'moodle:11': {
        files: [
          {
            name: 'a.pdf',
            link: 'https://learning.monash.edu/pluginfile.php/11/mod_folder/content/0/a.pdf?forcedownload=1',
          },
          { name: 'b / c d.txt' },
        ],
      },
    });
  });

  test('any other page is “changed”, never an empty week', () => {
    const good = weekPage(1, [item(11, 'page')]);
    for (const html of [
      '',
      '<html></html>',
      good.replace('path-course-view', 'path-login'),
      good.replaceAll('data-for="section"', 'data-for="part"'),
      // Moodle showed another week.
      weekPage(2, [item(11, 'page')]),
      good.replace('data-id="11"', 'data-id="x"'),
    ])
      expect(readWeek(html, 1)).toEqual(unread('changed'));
  });
});

describe('a text page and a folder', () => {
  const text = item(11, 'page', { text: '<p>High tide</p><img src="a.png">' });
  const folder = item(12, 'folder', { files: ['a.pdf'] });

  test('the text is taken as it stands, without the line under it', () => {
    expect(readTextPage(itemPage(text), 11)).toEqual(
      read({
        html: '<div class="no-overflow"><p>High tide</p><img src="a.png"></div>',
      }),
    );
  });

  test('one without words or pictures is empty', () => {
    const empty = { ...text, text: '<p> &nbsp;</p><style>p{}</style>' };
    expect(readTextPage(itemPage(empty), 11)).toEqual(read({ html: '' }));
  });

  test('the files of a folder come with their names and addresses', () => {
    expect(readFolderPage(itemPage(folder), 12)).toMatchObject(
      read({ files: [{ name: 'a.pdf' }] }),
    );
    const empty = { ...folder, files: [] };
    expect(readFolderPage(itemPage(empty), 12)).toEqual(read({ files: [] }));
  });

  test('only addresses where Moodle gives out files are taken', () => {
    const html = itemPage(folder).replace(
      'https://learning.monash.edu/pluginfile.php',
      'https://example.com/pluginfile.php',
    );
    expect(readFolderPage(html, 12)).toEqual(read({ files: [] }));
  });

  test('the page of another item, or of another kind, is “changed”', () => {
    expect(readTextPage(itemPage(text), 12)).toEqual(unread('changed'));
    expect(readTextPage(itemPage(folder), 12)).toEqual(unread('changed'));
    expect(readFolderPage(itemPage(text), 11)).toEqual(unread('changed'));
    const noBox = itemPage(text).replace('generalbox', 'newbox');
    expect(readTextPage(noBox, 11)).toEqual(unread('changed'));
    const noTree = itemPage(folder).replace('folder_tree0', 'files');
    expect(readFolderPage(noTree, 12)).toEqual(unread('changed'));
  });
});
