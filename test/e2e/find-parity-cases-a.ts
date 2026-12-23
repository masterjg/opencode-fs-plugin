import {
  atLeastOne,
  countIs,
  expectCount,
  hasSuffix,
  lines,
  OWNER_INFO,
} from './find-parity-support.js';
import {
  inodeCountsTwo,
  seedReference,
  tmpfsOnly,
} from './find-parity-support-inode.js';
import {
  magic0,
  magic1,
  magic2,
} from '../magic-numbers.js';
import {
  type ToolCase,
  toolCase,
} from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import type { RunSpecResult } from '../helpers.js';

/** CASES_A parity cases. */
export const CASES_A: readonly ToolCase[] = [
  toolCase(
    'matches symlink targets and full-path regexes',
    findTool,
    { lname: '*.txt', paths: ['.'] },
    { check: hasSuffix('link') },
  ),
  toolCase(
    'matches symlink targets and full-path regexes: ilname',
    findTool,
    { ilname: 'A.TXT', paths: ['.'] },
    { check: countIs(magic1) },
  ),
  toolCase(
    'matches symlink targets and full-path regexes: lname miss',
    findTool,
    { lname: '*.none', paths: ['.'] },
    { check: countIs(magic0) },
  ),
  toolCase(
    'matches symlink targets and full-path regexes: ilname miss',
    findTool,
    { ilname: '*.none', paths: ['.'] },
    { check: countIs(magic0) },
  ),
  toolCase(
    'matches symlink targets and full-path regexes: regex',
    findTool,
    { paths: ['.'], regex: 'a\\.txt$' },
    { check: countIs(magic1) },
  ),
  toolCase(
    'matches symlink targets and full-path regexes: iregex',
    findTool,
    { iregex: 'A\\.TXT$', paths: ['.'] },
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expectCount(result, magic1);
      },
    },
  ),

  toolCase(
    'matches owners, groups, links, inodes and same-file',
    findTool,
    { paths: ['.'], uid: OWNER_INFO.uid },
    { check: atLeastOne() },
  ),
  toolCase(
    'matches owners, groups, links, inodes and same-file: gid',
    findTool,
    { gid: OWNER_INFO.gid, paths: ['.'] },
    { check: atLeastOne() },
  ),
  toolCase(
    'matches owners, groups, links, inodes and same-file: user name',
    findTool,
    { paths: ['.'], user: OWNER_INFO.name },
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(lines(result).length).toBeGreaterThan(magic0);
      },
    },
  ),
  toolCase(
    'matches owners, groups, links, inodes and same-file: numeric group',
    findTool,
    { group: String(OWNER_INFO.gid), paths: ['.'] },
    { check: atLeastOne() },
  ),
  toolCase(
    'matches owners, groups, links, inodes and same-file: unknown user',
    findTool,
    { paths: ['.'], user: 'definitely-not-a-user' },
    { check: countIs(magic0) },
  ),
  toolCase(
    'matches owners, groups, links, inodes and same-file: links',
    findTool,
    { links: '+1', paths: ['.'] },
    { check: hasSuffix('a.txt') },
  ),
  toolCase(
    'matches owners, groups, links, inodes and same-file: inode',
    findTool,
    { paths: ['.'] },
    { check: inodeCountsTwo },
  ),
  toolCase(
    'matches owners, groups, links, inodes and same-file: samefile',
    findTool,
    { paths: ['.'], samefile: 'a.txt' },
    { check: countIs(magic2) },
  ),

  toolCase(
    'matches filesystem type and newerXY',
    findTool,
    { fstype: 'tmpfs', paths: ['.'] },
    { check: tmpfsOnly },
  ),
  toolCase(
    'matches filesystem type and newerXY: reference mtime',
    findTool,
    { newerXY: 'mm:reference', paths: ['.'] },
    { before: seedReference, check: hasSuffix('a.txt') },
  ),
  toolCase(
    'matches filesystem type and newerXY: size bytes',
    findTool,
    {
      paths: ['.'],
      size: '+1c',
      type: 'f',
    },
    { check: atLeastOne() },
  ),
  toolCase(
    'matches filesystem type and newerXY: size words',
    findTool,
    {
      paths: ['.'],
      size: '-10w',
      type: 'f',
    },
    { check: atLeastOne() },
  ),
  toolCase(
    'matches filesystem type and newerXY: size blocks',
    findTool,
    {
      paths: ['.'],
      size: '1b',
      type: 'f',
    },
    { check: countIs(magic0) },
  ),
];
