import { expect, it } from 'vitest';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { Comparator as SortComparator } from '@/tools/text/transform/sort/comparator.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('applies reverse, stable, and whole-line comparisons', (): void => {
  const comparator = new SortComparator();
  expect(comparator.applyReverse(THREE, { reverse: true })).toBe(-THREE);
  expect(comparator.applyReverse(THREE, {})).toBe(THREE);
  expect(comparator.compareWholeLine(
    'a',
    'b',
    {},
  )).toBeLessThan(ZERO);
  expect(comparator.compareWholeLine(
    'a',
    'a',
    {},
  )).toBe(ZERO);
  expect(comparator.compareWholeLine(
    'a',
    'b',
    { stable: true },
  )).toBe(ZERO);
});

it('extracts default and field sort keys', (): void => {
  const comparator = new SortComparator();
  expect(comparator.key('  a b', { ignoreLeadingBlanks: true })).toBe('a b');
  expect(comparator.key(' a', {})).toBe(' a');
  expect(comparator.key('a b', { field: TWO })).toBe('b');
  expect(comparator.key('a', { field: TWO })).toBe('');
  expect(comparator.key('a,b', { field: TWO, separator: ',' })).toBe('b');
});

it('extracts key ranges with character, blank, and separator rules', (): void => {
  const comparator = new SortComparator();
  const blankSpec = { modifiers: new Set(['b']), startField: ONE };
  expect(comparator.keyText(
    '  a b',
    blankSpec,
    {},
  )).toBe('a b');
  const rangeSpec = {
    endChar: THREE,
    endField: THREE,
    modifiers: new Set<string>(),
    startChar: TWO,
    startField: TWO,
  };
  expect(comparator.keyText(
    'a,b,c',
    rangeSpec,
    { separator: ',' },
  )).toBe(',c');
  expect(comparator.keyText('  a', {
    modifiers: new Set<string>(),
    startField: ONE,
  }, { ignoreLeadingBlanks: true })).toBe('a');
});
