import { expect, it } from 'vitest';
import { CompareSortValues } from '@/tools/text/transform/sort/compare-sort-values.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { ParseSortKey } from '@/tools/text/transform/sort/parse-sort-key.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

const INVALID_KEY = 'bad';
const values = new CompareSortValues();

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
  dictionary: { modifiers: new Set(['d']), startField: Digits.one },
  general: { modifiers: new Set(['g']), startField: Digits.one },
  human: { modifiers: new Set(['h']), startField: Digits.one },
  ignoreCase: { modifiers: new Set(['f']), startField: Digits.one },
  nonPrinting: { modifiers: new Set(['i']), startField: Digits.one },
  numeric: { modifiers: new Set(['n']), startField: Digits.one },
  version: { modifiers: new Set(['V']), startField: Digits.one },
};

it('parses sort key ranges and modifiers', (): void => {
  const parser = new ParseSortKey();
  expect(parser.parse('2,2n')).toEqual({
    endField: Digits.two,
    modifiers: new Set(['n']),
    startField: Digits.two,
  });
  expect(parser.parse('1.2,2.4Vb')).toEqual({
    endChar: Digits.four,
    endField: Digits.two,
    modifiers: new Set(['V', 'b']),
    startChar: Digits.two,
    startField: Digits.one,
  });
  expect(parser.parse('3')).toEqual({ modifiers: new Set([]), startField: Digits.three });
});

it('rejects invalid sort key expressions', (): void => {
  expect(() => new ParseSortKey().parse(INVALID_KEY)).toThrow(/invalid sort key/u);
});

it('compares version, general, and numeric values', (): void => {
  expect(compareWith({ version: true })('1.2', '1.10')).toBeLessThan(Digits.zero);
  expect(compareWith({}, specs.version)('1.2', '1.10')).toBeLessThan(Digits.zero);
  expect(compareWith({ generalNumeric: true })('abc', '1')).toBeLessThan(Digits.zero);
  expect(compareWith({}, specs.general)('2', '10')).toBeLessThan(Digits.zero);
  expect(compareWith({ numeric: true })('2', '10')).toBeLessThan(Digits.zero);
  expect(compareWith({}, specs.numeric)('2', '10')).toBeLessThan(Digits.zero);
});

it('compares human-readable values and text defaults', (): void => {
  expect(compareWith({ humanNumeric: true })('abc', '1K')).toBeLessThan(Digits.zero);
  expect(compareWith({ humanNumeric: true })('2', '1')).toBeGreaterThan(Digits.zero);
  expect(compareWith({ humanNumeric: true })('1k', '1K')).toBe(Digits.zero);
  expect(compareWith({}, specs.human)('1K', '2K')).toBeLessThan(Digits.zero);
  expect(compareWith({})('a', 'b')).toBeLessThan(Digits.zero);
});

it('normalizes non-printing, dictionary, and case differences', (): void => {
  expect(compareWith({ ignoreNonPrinting: true })('a\u0001', 'a')).toBe(Digits.zero);
  expect(compareWith({}, specs.nonPrinting)('a\u0001', 'a')).toBe(Digits.zero);
  expect(compareWith({})('a\u0001', 'a')).toBeTypeOf('number');
  expect(compareWith({ dictionary: true })('a!', 'a')).toBe(Digits.zero);
  expect(compareWith({}, specs.dictionary)('a!', 'a')).toBe(Digits.zero);
  expect(compareWith({ ignoreCase: true })('A', 'a')).toBe(Digits.zero);
  expect(compareWith({}, specs.ignoreCase)('A', 'a')).toBe(Digits.zero);
  expect(compareWith({})('A', 'a')).toBeTypeOf('number');
});

it('compares natural version parts', (): void => {
  expect(values.versionCompare('1.2', '1.10')).toBeLessThan(Digits.zero);
  expect(values.versionCompare('1a', '1b')).toBeLessThan(Digits.zero);
  expect(values.versionCompare('1', '1')).toBe(Digits.zero);
  expect(values.versionCompare('', '1')).toBeLessThan(Digits.zero);
  expect(values.versionCompare('1', '')).toBeGreaterThan(Digits.zero);
  expect(values.versionCompare('1.2.3', '1.2')).toBeGreaterThan(Digits.zero);
});
