import {
  EIGHT,
  ELEVEN,
  FIVE,
  FOUR,
  FOURTEEN,
  NINE,
  ONE,
  SEVEN,
  SEVENTEEN,
  SIX,
  SIXTEEN,
  TEN,
  THREE,
  TWELVE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { hookValue, stateExpect } from '../fixture-values.js';
import { NUMBER_13, NUMBER_15 } from '../numbers.js';
import { OCTAL_022 } from '../../src/core/numbers-base.js';

export const Q1: unknown[] = [
  {
    expect: stateExpect({ check: ZERO }),
    input: { lname: '*.txt', paths: ['.'] },
    name: 'matches symlink targets and full-path regexes',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: ONE }),
    input: { ilname: 'A.TXT', paths: ['.'] },
    name: 'matches symlink targets and full-path regexes: ilname',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: TWO }),
    input: { lname: '*.none', paths: ['.'] },
    name: 'matches symlink targets and full-path regexes: lname miss',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: THREE }),
    input: { ilname: '*.none', paths: ['.'] },
    name: 'matches symlink targets and full-path regexes: ilname miss',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: FOUR }),
    input: { paths: ['.'], regex: 'a\\.txt$' },
    name: 'matches symlink targets and full-path regexes: regex',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: FIVE }),
    input: { iregex: 'A\\.TXT$', paths: ['.'] },
    name: 'matches symlink targets and full-path regexes: iregex',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: SIX }),
    input: { paths: ['.'], uid: hookValue(ZERO) },
    name: 'matches owners, groups, links, inodes and same-file',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: SEVEN }),
    input: { gid: hookValue(ONE), paths: ['.'] },
    name: 'matches owners, groups, links, inodes and same-file: gid',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: EIGHT }),
    input: { paths: ['.'], user: hookValue(TWO) },
    name: 'matches owners, groups, links, inodes and same-file: user name',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: NINE }),
    input: { group: hookValue(THREE), paths: ['.'] },
    name: 'matches owners, groups, links, inodes and same-file: numeric group',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: TEN }),
    input: { paths: ['.'], user: 'definitely-not-a-user' },
    name: 'matches owners, groups, links, inodes and same-file: unknown user',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: ELEVEN }),
    input: { links: '+1', paths: ['.'] },
    name: 'matches owners, groups, links, inodes and same-file: links',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: TWELVE }),
    input: { paths: ['.'] },
    name: 'matches owners, groups, links, inodes and same-file: inode',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: NUMBER_13 }),
    input: { paths: ['.'], samefile: 'a.txt' },
    name: 'matches owners, groups, links, inodes and same-file: samefile',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: FOURTEEN }),
    input: { fstype: 'tmpfs', paths: ['.'] },
    name: 'matches filesystem type and newerXY',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: ZERO, check: NUMBER_15 }),
    input: { newerXY: 'mm:reference', paths: ['.'] },
    name: 'matches filesystem type and newerXY: reference mtime',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: SIXTEEN }),
    input: {
      paths: ['.'],
      size: '+1c',
      type: 'f',
    },
    name: 'matches filesystem type and newerXY: size bytes',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: SEVENTEEN }),
    input: {
      paths: ['.'],
      size: '-10w',
      type: 'f',
    },
    name: 'matches filesystem type and newerXY: size words',
    tool: 'find',
  },
  {
    expect: stateExpect({ check: OCTAL_022 }),
    input: {
      paths: ['.'],
      size: '1b',
      type: 'f',
    },
    name: 'matches filesystem type and newerXY: size blocks',
    tool: 'find',
  },
];
