import {
  EIGHT,
  ELEVEN,
  FIVE,
  FOUR,
  FOURTEEN,
  NINE,
  ONE,
  SEVEN,
  SIX,
  TEN,
  THREE,
  TWELVE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { hookValue, stateExpect } from '../fixture-values.js';
import { NUMBER_13 } from '../numbers.js';

export const Q1: unknown[] = [
  {
    expect: stateExpect({ check: ZERO }),
    input: { pathPattern: '*sub*', paths: ['.'] },
    name: 'matches filesystem type and newerXY: path pattern',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: ONE }),
    input: {
      paths: ['.'],
      size: '1',
      type: 'f',
    },
    name: 'matches filesystem type and newerXY: size without suffix',
    tool: 'find',
  },
  {
    expect: { error: 'invalid' },
    input: { paths: ['.'], size: 'bogus' },
    name: 'matches filesystem type and newerXY: invalid size',
    tool: 'find',
  },
  {
    expect: { error: 'invalid' },
    input: { newerXY: 'bad', paths: ['.'] },
    name: 'matches filesystem type and newerXY: invalid newerXY',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: TWO }),
    input: { mmin: '-1', paths: ['.'] },
    name: 'supports age, empty, permission, link count and group predicates',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: THREE }),
    input: { mmin: '+1', paths: ['.'] },
    name: 'supports age, empty, permission, link count and group predicates: old minutes',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: ZERO, check: FOUR }),
    input: { empty: true, paths: ['.'] },
    name: 'supports age, empty, permission, link count and group predicates: empty',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: ONE, check: FIVE }),
    input: { paths: ['.'], perm: '640' },
    name: 'supports age, empty, permission, link count and group predicates: permission',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: SIX }),
    input: { links: '-3', paths: ['.'] },
    name: 'supports age, empty, permission, link count and group predicates: links below',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: SEVEN }),
    input: { links: '2', paths: ['.'] },
    name: 'supports age, empty, permission, link count and group predicates: links exact',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: EIGHT }),
    input: { group: 'root', paths: ['.'] },
    name: 'supports age, empty, permission, link count and group predicates: root group',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: NINE }),
    input: { group: 'definitely-not-a-group', paths: ['.'] },
    name: 'supports age, empty, permission, link count and group predicates: unknown group',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: TEN }),
    input: { fstype: hookValue(ZERO), paths: ['.'] },
    name: 'supports age, empty, permission, link count and group predicates: filesystem',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: ELEVEN }),
    input: { fstype: 'definitely-not-a-fs', paths: ['.'] },
    name: 'supports age, empty, permission, link count and group predicates: unknown filesystem',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: TWO, check: TWELVE }),
    input: { newerXY: 'aa:reference', paths: ['.'] },
    name: 'supports newerXY time fields',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: THREE, check: NUMBER_13 }),
    input: { newerXY: 'cc:reference', paths: ['.'] },
    name: 'supports newerXY time fields: ctime',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: FOUR, check: FOURTEEN }),
    input: { newerXY: 'BB:reference', paths: ['.'] },
    name: 'supports newerXY time fields: birth',
    tool: 'find',
  },
  {
    expect: { stdoutContains: 'a.txt' },
    input: {
      name: 'a.txt',
      paths: ['.'],
      printf: hookValue(ONE),
    },
    name: 'formats printf output including timestamps and escapes',
    tool: 'find',
  },
  {
    expect: { stdoutContains: '\\' },
    input: {
      name: 'a.txt',
      paths: ['.'],
      printf: '\\',
    },
    name: 'formats printf output including timestamps and escapes: trailing escape',
    tool: 'find',
  },
  {
    expect: { stdoutContains: 'a.txt' },
    input: {
      name: 'link',
      paths: ['.'],
      printf: '%l\\n',
    },
    name: 'formats printf output including timestamps and escapes: link target',
    tool: 'find',
  },
];
