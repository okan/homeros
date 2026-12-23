import { test, expect } from '@playwright/test';
import { createExportData, validateImport } from '../src/utils/dataExport';
import type { Habit, HomerosExport, Slot, Todo } from '../src/types';

// Plain function tests; these run in Node without opening a browser page

const slots: Slot[] = [
  {
    id: 's1',
    name: 'Work',
    icon: 'Briefcase',
    order: 0,
    links: [
      { id: 'l1', title: 'Docs', url: 'https://example.com/docs', order: 0 },
      {
        id: 'l2',
        title: 'Wiki',
        url: 'http://wiki.test/',
        description: 'internal',
        tags: ['a', 'b'],
        order: 1,
      },
    ],
  },
];
const todos: Todo[] = [
  {
    id: 't1',
    text: 'Ship',
    completed: false,
    deadline: '2027-01-05',
    createdAt: '2026-12-01T10:00:00.000Z',
    order: 0,
  },
];
const habits: Habit[] = [{ id: 'h1', text: 'Read', completedDates: ['2026-12-22', '2026-12-23'] }];

const exported = (): HomerosExport => createExportData(slots, todos, habits);

// A backup file with one thing changed; `file` is loosely typed so tests can break it
const fileWith = (change: (file: any) => void): string => {
  const file = JSON.parse(JSON.stringify(exported()));
  change(file);
  return JSON.stringify(file);
};

test('accepts a backup written by the export', () => {
  const file = exported();
  expect(validateImport(JSON.stringify(file))).toEqual({
    valid: true,
    data: file,
    skippedLinks: 0,
  });
});

// Versions before 0.0.5 accepted any address, so a user's own backup can hold such a link; the
// rest of the file still imports
test('leaves out links that are not on the web and counts them', () => {
  for (const url of [
    'javascript:alert(1)',
    'file:///etc/passwd',
    'chrome://settings/',
    'data:text/html,x',
    'mailto:someone@example.com',
    'x',
  ]) {
    const result = validateImport(fileWith((f) => (f.data.bookmarks[0].links[0].url = url)));
    expect(result.valid, url).toBe(true);
    expect(result.skippedLinks, url).toBe(1);
    expect(
      result.data!.data.bookmarks[0].links.map((link) => link.url),
      url,
    ).toEqual(['http://wiki.test/']);
  }
});

test('rejects fields of the wrong type', () => {
  const cases: [(file: any) => void, string][] = [
    [(f) => (f.data.bookmarks[0].name = { a: 1 }), 'Invalid slot structure'],
    [(f) => (f.data.bookmarks[0].icon = 7), 'Invalid slot structure'],
    [(f) => (f.data.bookmarks[0].links[0].title = { a: 1 }), 'Invalid link structure'],
    [(f) => (f.data.bookmarks[0].links[0].url = 5), 'Invalid link structure'],
    [(f) => (f.data.bookmarks[0].links[0].description = 123), 'Invalid link structure'],
    [(f) => (f.data.bookmarks[0].links[0].tags = 'a'), 'Invalid link structure'],
    [(f) => (f.data.bookmarks[0].links[0].tags = ['a', 1]), 'Invalid link structure'],
    [(f) => (f.data.bookmarks[0].links[0].order = 'x'), 'Invalid link structure'],
    [(f) => (f.data.todos[0].text = ['x']), 'Invalid todo structure'],
    [(f) => (f.data.todos[0].deadline = 5), 'Invalid todo structure'],
    [(f) => (f.data.habits[0].completedDates = [1]), 'Invalid habit structure'],
    [(f) => (f.data.habits[0].completedDates = ['yesterday']), 'Invalid habit structure'],
  ];
  for (const [change, error] of cases) {
    expect(validateImport(fileWith(change)), change.toString()).toEqual({ valid: false, error });
  }
});

test('drops fields the app does not know', () => {
  const file = exported();
  const result = validateImport(
    fileWith((f) => {
      f.exportedAt = file.exportedAt;
      f.extra = true;
      f.data.snippets = [{ id: 'x', key: 'k', value: 'secret', createdAt: 'now' }];
      f.data.bookmarks[0].extra = { junk: true };
      f.data.bookmarks[0].links[0].onclick = 'alert(1)';
      f.data.todos[0].extra = 1;
      f.data.habits[0].extra = 1;
    }),
  );
  expect(result).toEqual({ valid: true, data: file, skippedLinks: 0 });
});

test('fills in what older backups leave out', () => {
  const result = validateImport(
    fileWith((f) => {
      f.exportedAt = '2026-06-01T00:00:00.000Z';
      delete f.data.bookmarks[0].icon;
      delete f.data.bookmarks[0].order;
      delete f.data.bookmarks[0].links[1].order;
      delete f.data.todos[0].createdAt;
      delete f.data.todos[0].order;
      f.data.todos[0].deadline = null;
    }),
  );
  expect(result.valid).toBe(true);
  const data = result.data!.data;
  expect(data.bookmarks[0].icon).toBe('Folder');
  expect(data.bookmarks[0].order).toBe(0);
  expect(data.bookmarks[0].links[1].order).toBe(1);
  expect(data.todos[0].createdAt).toBe('2026-06-01T00:00:00.000Z');
  expect(data.todos[0].order).toBe(0);
  expect('deadline' in data.todos[0]).toBe(false);
});
