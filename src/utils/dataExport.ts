import { isValidUrl } from './url';
import type { Slot, Link, Todo, Habit, HomerosExport } from '../types';

export interface ValidationResult {
  valid: boolean;
  error?: string;
  data?: HomerosExport;
}

export interface ImportSummary {
  slots: number;
  links: number;
  todos: number;
  habits: number;
}

export const createExportData = (
  bookmarks: Slot[],
  todos: Todo[],
  habits: Habit[]
): HomerosExport => {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      bookmarks,
      todos,
      habits,
    },
  };
};

export const downloadExport = (data: HomerosExport): void => {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `homeros-backup-${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// A backup file can come from anywhere, so nothing in it is trusted: every value is checked and
// the result is rebuilt from the fields the app knows, leaving everything else behind
class ImportError extends Error {}

type Check<T> = (value: unknown) => value is T;

const isRecord: Check<Record<string, unknown>> = (value): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString: Check<string> = (value): value is string => typeof value === 'string';
const isText: Check<string> = (value): value is string => isString(value) && value.length > 0;
const isBoolean: Check<boolean> = (value): value is boolean => typeof value === 'boolean';
const isFiniteNumber: Check<number> = (value): value is number => Number.isFinite(value);
const isStringList: Check<string[]> = (value): value is string[] =>
  Array.isArray(value) && value.every(isString);
// Habit days are stored as yyyy-MM-dd
const isDayList: Check<string[]> = (value): value is string[] =>
  isStringList(value) && value.every((day) => /^\d{4}-\d{2}-\d{2}$/.test(day));

const required = <T>(value: unknown, check: Check<T>, error: string): T => {
  if (!check(value)) throw new ImportError(error);
  return value;
};

// A field the file may leave out (or set to null); when present it still has to be the right type
const optional = <T>(value: unknown, check: Check<T>, error: string): T | undefined =>
  value === undefined || value === null ? undefined : required(value, check, error);

const readLink = (value: unknown, index: number): Link => {
  const error = 'Invalid link structure';
  const fields = required(value, isRecord, error);

  const url = required(fields.url, isString, error);
  // Links end up in href attributes, so only web pages are let in
  if (!isValidUrl(url)) throw new ImportError('Only http and https links can be imported');

  const link: Link = {
    id: required(fields.id, isText, error),
    title: required(fields.title, isText, error),
    url,
    order: optional(fields.order, isFiniteNumber, error) ?? index,
  };
  const description = optional(fields.description, isString, error);
  if (description !== undefined) link.description = description;
  const tags = optional(fields.tags, isStringList, error);
  if (tags !== undefined) link.tags = tags;
  return link;
};

const readSlot = (value: unknown, index: number): Slot => {
  const error = 'Invalid slot structure';
  const fields = required(value, isRecord, error);

  return {
    id: required(fields.id, isText, error),
    name: required(fields.name, isText, error),
    icon: optional(fields.icon, isString, error) ?? 'Folder',
    order: optional(fields.order, isFiniteNumber, error) ?? index,
    links: required(fields.links, Array.isArray, error).map(readLink),
  };
};

const readTodo = (value: unknown, index: number, exportedAt: string): Todo => {
  const error = 'Invalid todo structure';
  const fields = required(value, isRecord, error);

  const todo: Todo = {
    id: required(fields.id, isText, error),
    text: required(fields.text, isText, error),
    completed: required(fields.completed, isBoolean, error),
    createdAt: optional(fields.createdAt, isString, error) ?? exportedAt,
    order: optional(fields.order, isFiniteNumber, error) ?? index,
  };
  const deadline = optional(fields.deadline, isString, error);
  if (deadline !== undefined) todo.deadline = deadline;
  return todo;
};

const readHabit = (value: unknown): Habit => {
  const error = 'Invalid habit structure';
  const fields = required(value, isRecord, error);

  return {
    id: required(fields.id, isText, error),
    text: required(fields.text, isText, error),
    completedDates: required(fields.completedDates, isDayList, error),
  };
};

const readExport = (value: unknown): HomerosExport => {
  const file = required(value, isRecord, 'Unsupported file version');
  if (file.version !== 1) throw new ImportError('Unsupported file version');

  const data = required(file.data, isRecord, 'Missing data field');
  const bookmarks = required(data.bookmarks, Array.isArray, 'Invalid bookmarks data');
  const todos = required(data.todos, Array.isArray, 'Invalid todos data');
  const habits = required(data.habits, Array.isArray, 'Invalid habits data');

  // Only used as a fallback date, so a missing or odd value isn't worth rejecting the file for
  const exportedAt = isString(file.exportedAt) ? file.exportedAt : new Date().toISOString();

  return {
    version: 1,
    exportedAt,
    data: {
      bookmarks: bookmarks.map(readSlot),
      todos: todos.map((todo, index) => readTodo(todo, index, exportedAt)),
      habits: habits.map((habit) => readHabit(habit)),
    },
  };
};

export const validateImport = (fileContent: string): ValidationResult => {
  try {
    return { valid: true, data: readExport(JSON.parse(fileContent)) };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof ImportError ? error.message : 'Invalid JSON format',
    };
  }
};

export const getImportSummary = (data: HomerosExport): ImportSummary => {
  const totalLinks = data.data.bookmarks.reduce(
    (sum, slot) => sum + slot.links.length,
    0
  );

  return {
    slots: data.data.bookmarks.length,
    links: totalLinks,
    todos: data.data.todos.length,
    habits: data.data.habits.length,
  };
};

export const mergeBookmarks = (
  existing: Slot[],
  imported: Slot[]
): Slot[] => {
  const result = [...existing];
  let maxOrder = Math.max(...existing.map((s) => s.order), -1);

  for (const importedSlot of imported) {
    const existingSlot = result.find(
      (s) => s.name.toLowerCase() === importedSlot.name.toLowerCase()
    );

    if (existingSlot) {
      const existingUrls = new Set(
        existingSlot.links.map((l) => l.url.toLowerCase())
      );
      let linkMaxOrder = Math.max(...existingSlot.links.map((l) => l.order), -1);

      for (const link of importedSlot.links) {
        if (!existingUrls.has(link.url.toLowerCase())) {
          linkMaxOrder++;
          existingSlot.links.push({
            ...link,
            id: crypto.randomUUID(),
            order: linkMaxOrder,
          });
        }
      }
    } else {
      maxOrder++;
      const newSlot: Slot = {
        ...importedSlot,
        id: crypto.randomUUID(),
        order: maxOrder,
        links: importedSlot.links.map((link, index) => ({
          ...link,
          id: crypto.randomUUID(),
          order: index,
        })),
      };
      result.push(newSlot);
    }
  }

  return result;
};

export const mergeTodos = (existing: Todo[], imported: Todo[]): Todo[] => {
  const result = [...existing];
  let maxOrder = Math.max(...existing.map((t) => t.order), -1);

  const existingKeys = new Set(
    existing.map((t) => `${t.text.toLowerCase()}|${t.deadline || ''}`)
  );

  for (const todo of imported) {
    const key = `${todo.text.toLowerCase()}|${todo.deadline || ''}`;
    if (!existingKeys.has(key)) {
      maxOrder++;
      result.push({
        ...todo,
        id: crypto.randomUUID(),
        order: maxOrder,
      });
    }
  }

  return result;
};

export const mergeHabits = (existing: Habit[], imported: Habit[]): Habit[] => {
  const result = [...existing];

  for (const importedHabit of imported) {
    const existingHabit = result.find(
      (h) => h.text.toLowerCase() === importedHabit.text.toLowerCase()
    );

    if (existingHabit) {
      const dateSet = new Set([
        ...existingHabit.completedDates,
        ...importedHabit.completedDates,
      ]);
      existingHabit.completedDates = Array.from(dateSet).sort();
    } else {
      result.push({
        ...importedHabit,
        id: crypto.randomUUID(),
      });
    }
  }

  return result;
};

export const regenerateIds = (data: HomerosExport): HomerosExport => {
  return {
    ...data,
    data: {
      bookmarks: data.data.bookmarks.map((slot, slotIndex) => ({
        ...slot,
        id: crypto.randomUUID(),
        order: slotIndex,
        links: slot.links.map((link, linkIndex) => ({
          ...link,
          id: crypto.randomUUID(),
          order: linkIndex,
        })),
      })),
      todos: data.data.todos.map((todo, index) => ({
        ...todo,
        id: crypto.randomUUID(),
        order: index,
      })),
      habits: data.data.habits.map((habit) => ({
        ...habit,
        id: crypto.randomUUID(),
      })),
    },
  };
};
