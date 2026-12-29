import { expect, it } from 'vitest';
import { CompareSortValues } from '@/tools/text/transform/sort/compare-sort-values.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { ParseSortKey } from '@/tools/text/transform/sort/parse-sort-key.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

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
  dictionary: { modifiers: new Set(['d']), startField: ONE },
  general: { modifiers: new Set(['g']), startField: ONE },
  human: { modifiers: new Set(['h']), startField: ONE },
  ignoreCase: { modifiers: new Set(['f']), startField: ONE },
  nonPrinting: { modifiers: new Set(['i']), startField: ONE },
  numeric: { modifiers: new Set(['n']), startField: ONE },
  version: { modifiers: new Set(['V']), startField: ONE },
};

it('parses sort key ranges and modifiers', (): void => {
  const parser = new ParseSortKey();
  expect(parser.parse('2,2n')).toEqual({
    endField: TWO,
    modifiers: new Set(['n']),
    startField: TWO,
  });
  expect(parser.parse('1.2,2.4Vb')).toEqual({
    endChar: FOUR,
    endField: TWO,
    modifiers: new Set(['V', 'b']),
    startChar: TWO,
    startField: ONE,
  });
  expect(parser.parse('3')).toEqual({ modifiers: new Set([]), startField: THREE });
});

it('rejects invalid sort key expressions', (): void => {
  expect(() => new ParseSortKey().parse(INVALID_KEY)).toThrow(/invalid sort key/u);
});

it('compares version, general, and numeric values', (): void => {
  expect(compareWith({ version: true })('1.2', '1.10')).toBeLessThan(ZERO);
  expect(compareWith({}, specs.version)('1.2', '1.10')).toBeLessThan(ZERO);
  expect(compareWith({ generalNumeric: true })('abc', '1')).toBeLessThan(ZERO);
  expect(compareWith({}, specs.general)('2', '10')).toBeLessThan(ZERO);
  expect(compareWith({ numeric: true })('2', '10')).toBeLessThan(ZERO);
  expect(compareWith({}, specs.numeric)('2', '10')).toBeLessThan(ZERO);
});

it('compares human-readable values and text defaults', (): void => {
  expect(compareWith({ humanNumeric: true })('abc', '1K')).toBeLessThan(ZERO);
  expect(compareWith({ humanNumeric: true })('2', '1')).toBeGreaterThan(ZERO);
  expect(compareWith({ humanNumeric: true })('1k', '1K')).toBe(ZERO);
  expect(compareWith({}, specs.human)('1K', '2K')).toBeLessThan(ZERO);
  expect(compareWith({})('a', 'b')).toBeLessThan(ZERO);
});

it('normalizes non-printing, dictionary, and case differences', (): void => {
  expect(compareWith({ ignoreNonPrinting: true })('a\u0001', 'a')).toBe(ZERO);
  expect(compareWith({}, specs.nonPrinting)('a\u0001', 'a')).toBe(ZERO);
  expect(compareWith({})('a\u0001', 'a')).toBeTypeOf('number');
  expect(compareWith({ dictionary: true })('a!', 'a')).toBe(ZERO);
  expect(compareWith({}, specs.dictionary)('a!', 'a')).toBe(ZERO);
  expect(compareWith({ ignoreCase: true })('A', 'a')).toBe(ZERO);
  expect(compareWith({}, specs.ignoreCase)('A', 'a')).toBe(ZERO);
  expect(compareWith({})('A', 'a')).toBeTypeOf('number');
});

it('compares natural version parts', (): void => {
  expect(values.versionCompare('1.2', '1.10')).toBeLessThan(ZERO);
  expect(values.versionCompare('1a', '1b')).toBeLessThan(ZERO);
  expect(values.versionCompare('1', '1')).toBe(ZERO);
  expect(values.versionCompare('', '1')).toBeLessThan(ZERO);
  expect(values.versionCompare('1', '')).toBeGreaterThan(ZERO);
  expect(values.versionCompare('1.2.3', '1.2')).toBeGreaterThan(ZERO);
});
