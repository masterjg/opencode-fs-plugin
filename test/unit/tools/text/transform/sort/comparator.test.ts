import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { Comparator as SortComparator } from '@/tools/text/transform/sort/comparator.js';

it('applies reverse, stable, and whole-line comparisons', (): void => {
  const comparator = new SortComparator();
  expect(comparator.applyReverse(Digits.three, { reverse: true })).toBe(-Digits.three);
  expect(comparator.applyReverse(Digits.three, {})).toBe(Digits.three);
  expect(comparator.compareWholeLine(
    'a',
    'b',
    {},
  )).toBeLessThan(Digits.zero);
  expect(comparator.compareWholeLine(
    'a',
    'a',
    {},
  )).toBe(Digits.zero);
  expect(comparator.compareWholeLine(
    'a',
    'b',
    { stable: true },
  )).toBe(Digits.zero);
});

it('extracts default and field sort keys', (): void => {
  const comparator = new SortComparator();
  expect(comparator.key('  a b', { ignoreLeadingBlanks: true })).toBe('a b');
  expect(comparator.key(' a', {})).toBe(' a');
  expect(comparator.key('a b', { field: Digits.two })).toBe('b');
  expect(comparator.key('a', { field: Digits.two })).toBe('');
  expect(comparator.key('a,b', { field: Digits.two, separator: ',' })).toBe('b');
});

it('extracts key ranges with character, blank, and separator rules', (): void => {
  const comparator = new SortComparator();
  const blankSpec = { modifiers: new Set(['b']), startField: Digits.one };
  expect(comparator.keyText(
    '  a b',
    blankSpec,
    {},
  )).toBe('a b');
  const rangeSpec = {
    endChar: Digits.three,
    endField: Digits.three,
    modifiers: new Set<string>(),
    startChar: Digits.two,
    startField: Digits.two,
  };
  expect(comparator.keyText(
    'a,b,c',
    rangeSpec,
    { separator: ',' },
  )).toBe(',c');
  expect(comparator.keyText('  a', {
    modifiers: new Set<string>(),
    startField: Digits.one,
  }, { ignoreLeadingBlanks: true })).toBe('a');
});
