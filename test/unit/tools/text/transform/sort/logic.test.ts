import { expect, it } from 'vitest';
import { CompareSortValues } from '@/tools/text/transform/sort/values/compare-sort-values.js';
import { ParseSortKey } from '@/tools/text/transform/sort/parse-sort-key.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

const END_SORT_CHAR = 4;

const EQUAL_COMPARISON_RESULT = 0;

const FIRST_SORT_FIELD = 1;

const INVALID_KEY = 'bad';

const SECOND_SORT_CHAR = 2;

const SECOND_SORT_FIELD = 2;

const THIRD_SORT_FIELD = 3;

const values = new CompareSortValues();

/**
 * Builds a comparator for the given sort input and key spec.
 *
 * @param input The input argument.
 * @param spec The spec input.
 * @returns The resulting value.
 */
const compareWith = function compareWith(
  input: Ro<SortInput>,
  spec?: Ro<SortKeySpec>,
): (left: string, right: string) => number {
  return (left: string, right: string): number => values.compare(
    left,
    right,
    input,
    spec,
  );
};

const specs: Readonly<Record<string, SortKeySpec>> = {
  dictionary: { modifiers: new Set(['d']), startField: FIRST_SORT_FIELD },
  general: { modifiers: new Set(['g']), startField: FIRST_SORT_FIELD },
  human: { modifiers: new Set(['h']), startField: FIRST_SORT_FIELD },
  ignoreCase: { modifiers: new Set(['f']), startField: FIRST_SORT_FIELD },
  nonPrinting: { modifiers: new Set(['i']), startField: FIRST_SORT_FIELD },
  numeric: { modifiers: new Set(['n']), startField: FIRST_SORT_FIELD },
  version: { modifiers: new Set(['V']), startField: FIRST_SORT_FIELD },
};

it('parses sort key ranges and modifiers', (): void => {
  const parser = new ParseSortKey();
  expect(parser.parse('2,2n')).toEqual({
    endField: SECOND_SORT_FIELD,
    modifiers: new Set(['n']),
    startField: SECOND_SORT_FIELD,
  });
  expect(parser.parse('1.2,2.4Vb')).toEqual({
    endChar: END_SORT_CHAR,
    endField: SECOND_SORT_FIELD,
    modifiers: new Set(['V', 'b']),
    startChar: SECOND_SORT_CHAR,
    startField: FIRST_SORT_FIELD,
  });
  expect(parser.parse('3')).toEqual({ modifiers: new Set([]), startField: THIRD_SORT_FIELD });
});

it('rejects invalid sort key expressions', (): void => {
  expect(() => new ParseSortKey().parse(INVALID_KEY)).toThrow(/invalid sort key/u);
});

it('compares version, general, and numeric values', (): void => {
  expect(compareWith({ version: true })('1.2', '1.10')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(compareWith({}, specs.version)('1.2', '1.10')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(compareWith({ generalNumeric: true })('abc', '1')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(compareWith({}, specs.general)('2', '10')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(compareWith({ numeric: true })('2', '10')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(compareWith({}, specs.numeric)('2', '10')).toBeLessThan(EQUAL_COMPARISON_RESULT);
});

it('compares human-readable values and text defaults', (): void => {
  expect(compareWith({ humanNumeric: true })('abc', '1K')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(compareWith({ humanNumeric: true })('2', '1')).toBeGreaterThan(EQUAL_COMPARISON_RESULT);
  expect(compareWith({ humanNumeric: true })('1k', '1K')).toBe(EQUAL_COMPARISON_RESULT);
  expect(compareWith({}, specs.human)('1K', '2K')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(compareWith({})('a', 'b')).toBeLessThan(EQUAL_COMPARISON_RESULT);
});

it('normalizes non-printing, dictionary, and case differences', (): void => {
  expect(compareWith({ ignoreNonPrinting: true })('a\u0001', 'a')).toBe(EQUAL_COMPARISON_RESULT);
  expect(compareWith({}, specs.nonPrinting)('a\u0001', 'a')).toBe(EQUAL_COMPARISON_RESULT);
  expect(compareWith({})('a\u0001', 'a')).toBeTypeOf('number');
  expect(compareWith({ dictionary: true })('a!', 'a')).toBe(EQUAL_COMPARISON_RESULT);
  expect(compareWith({}, specs.dictionary)('a!', 'a')).toBe(EQUAL_COMPARISON_RESULT);
  expect(compareWith({ ignoreCase: true })('A', 'a')).toBe(EQUAL_COMPARISON_RESULT);
  expect(compareWith({}, specs.ignoreCase)('A', 'a')).toBe(EQUAL_COMPARISON_RESULT);
  expect(compareWith({})('A', 'a')).toBeTypeOf('number');
});

it('compares natural version parts', (): void => {
  expect(values.versionCompare('1.2', '1.10')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(values.versionCompare('1a', '1b')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(values.versionCompare('1', '1')).toBe(EQUAL_COMPARISON_RESULT);
  expect(values.versionCompare('', '1')).toBeLessThan(EQUAL_COMPARISON_RESULT);
  expect(values.versionCompare('1', '')).toBeGreaterThan(EQUAL_COMPARISON_RESULT);
  expect(values.versionCompare('1.2.3', '1.2')).toBeGreaterThan(EQUAL_COMPARISON_RESULT);
});
