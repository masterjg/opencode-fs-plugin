import { expect, it } from 'vitest';
import { Comparator as SortComparator } from '@/tools/text/transform/sort/comparator.js';

const EQUAL_COMPARISON_RESULT = 0;

const FIRST_SORT_FIELD = 1;

const RANGE_END_CHAR = 3;

const RANGE_END_FIELD = 3;

const RANGE_START_CHAR = 2;

const RANGE_START_FIELD = 2;

const SAMPLE_COMPARISON_RESULT = 3;

const SECOND_SORT_FIELD = 2;

it('applies reverse, stable, and whole-line comparisons', (): void => {
  const comparator = new SortComparator();
  expect(comparator.applyReverse(SAMPLE_COMPARISON_RESULT, { reverse: true })).toBe(-SAMPLE_COMPARISON_RESULT);
  expect(comparator.applyReverse(SAMPLE_COMPARISON_RESULT, {})).toBe(SAMPLE_COMPARISON_RESULT);
  expect(comparator.compareWholeLine(
    'a',
    'b',
    {},
  )).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(comparator.compareWholeLine(
    'a',
    'a',
    {},
  )).toBe(EQUAL_COMPARISON_RESULT);
  expect(comparator.compareWholeLine(
    'a',
    'b',
    { stable: true },
  )).toBe(EQUAL_COMPARISON_RESULT);
});

it('extracts default and field sort keys', (): void => {
  const comparator = new SortComparator();
  expect(comparator.key('  a b', { ignoreLeadingBlanks: true })).toBe('a b');
  expect(comparator.key(' a', {})).toBe(' a');
  expect(comparator.key('a b', { field: SECOND_SORT_FIELD })).toBe('b');
  expect(comparator.key('a', { field: SECOND_SORT_FIELD })).toBe('');
  expect(comparator.key('a,b', { field: SECOND_SORT_FIELD, separator: ',' })).toBe('b');
});

it('extracts key ranges with character, blank, and separator rules', (): void => {
  const comparator = new SortComparator();

  const blankSpec = { modifiers: new Set(['b']), startField: FIRST_SORT_FIELD };
  expect(comparator.keyText(
    '  a b',
    blankSpec,
    {},
  )).toBe('a b');
  const rangeSpec = {
    endChar: RANGE_END_CHAR,
    endField: RANGE_END_FIELD,
    modifiers: new Set<string>(),
    startChar: RANGE_START_CHAR,
    startField: RANGE_START_FIELD,
  };
  expect(comparator.keyText(
    'a,b,c',
    rangeSpec,
    { separator: ',' },
  )).toBe(',c');
  expect(comparator.keyText('  a', {
    modifiers: new Set<string>(),
    startField: FIRST_SORT_FIELD,
  }, { ignoreLeadingBlanks: true })).toBe('a');
});
