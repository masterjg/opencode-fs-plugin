import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  atLeastOne,
  countIs,
  expectCount,
  foundAtLeastZero,
  FS_TYPE,
  hasSuffix,
  inodeCountsTwo,
  lines,
  OWNER_INFO,
  PRINTF_FORMAT,
  seedFile,
  seedReference,
  setup,
  tmpfsOnly,
} from './find-parity-support.js';
import {
  type CaseContext,
  defineToolCases,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  magic0,
  magic0o640,
  magic1,
  magic2,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import type { RunSpecResult } from '../helpers.js';

const CASES: readonly ToolCase[] = [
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
  toolCase(
    'matches filesystem type and newerXY: path pattern',
    findTool,
    { pathPattern: '*sub*', paths: ['.'] },
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(lines(result).some((line: string): boolean => line.includes('sub'))).toBe(true);
      },
    },
  ),
  toolCase(
    'matches filesystem type and newerXY: size without suffix',
    findTool,
    {
      paths: ['.'],
      size: '1',
      type: 'f',
    },
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        foundAtLeastZero(result);
      },
    },
  ),
  toolCase(
    'matches filesystem type and newerXY: invalid size',
    findTool,
    { paths: ['.'], size: 'bogus' },
    { error: 'invalid' },
  ),
  toolCase(
    'matches filesystem type and newerXY: invalid newerXY',
    findTool,
    { newerXY: 'bad', paths: ['.'] },
    { error: 'invalid' },
  ),

  toolCase(
    'supports age, empty, permission, link count and group predicates',
    findTool,
    { mmin: '-1', paths: ['.'] },
    { check: atLeastOne() },
  ),
  toolCase(
    'supports age, empty, permission, link count and group predicates: old minutes',
    findTool,
    { mmin: '+1', paths: ['.'] },
    { check: countIs(magic0) },
  ),
  toolCase(
    'supports age, empty, permission, link count and group predicates: empty',
    findTool,
    { empty: true, paths: ['.'] },
    {
      before: async (context: DeepReadonly<CaseContext>): Promise<void> => {
        await seedFile(
          context,
          'empty',
          '',
        );
      },
      check: hasSuffix('empty'),
    },
  ),
  toolCase(
    'supports age, empty, permission, link count and group predicates: permission',
    findTool,
    { paths: ['.'], perm: '640' },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await fs.chmod(path.join(root, 'a.txt'), magic0o640);
      },
      check: atLeastOne(),
    },
  ),
  toolCase(
    'supports age, empty, permission, link count and group predicates: links below',
    findTool,
    { links: '-3', paths: ['.'] },
    { check: atLeastOne() },
  ),
  toolCase(
    'supports age, empty, permission, link count and group predicates: links exact',
    findTool,
    { links: '2', paths: ['.'] },
    { check: atLeastOne() },
  ),
  toolCase(
    'supports age, empty, permission, link count and group predicates: root group',
    findTool,
    { group: 'root', paths: ['.'] },
    { check: foundAtLeastZero },
  ),
  toolCase(
    'supports age, empty, permission, link count and group predicates: unknown group',
    findTool,
    { group: 'definitely-not-a-group', paths: ['.'] },
    { check: countIs(magic0) },
  ),
  toolCase(
    'supports age, empty, permission, link count and group predicates: filesystem',
    findTool,
    { fstype: FS_TYPE, paths: ['.'] },
    { check: atLeastOne() },
  ),
  toolCase(
    'supports age, empty, permission, link count and group predicates: unknown filesystem',
    findTool,
    { fstype: 'definitely-not-a-fs', paths: ['.'] },
    { check: countIs(magic0) },
  ),

  toolCase(
    'supports newerXY time fields',
    findTool,
    { newerXY: 'aa:reference', paths: ['.'] },
    { before: seedReference, check: foundAtLeastZero },
  ),
  toolCase(
    'supports newerXY time fields: ctime',
    findTool,
    { newerXY: 'cc:reference', paths: ['.'] },
    { before: seedReference, check: foundAtLeastZero },
  ),
  toolCase(
    'supports newerXY time fields: birth',
    findTool,
    { newerXY: 'BB:reference', paths: ['.'] },
    { before: seedReference, check: foundAtLeastZero },
  ),

  toolCase(
    'formats printf output including timestamps and escapes',
    findTool,
    {
      name: 'a.txt',
      paths: ['.'],
      printf: PRINTF_FORMAT,
    },
    { stdoutContains: 'a.txt' },
  ),
  toolCase(
    'formats printf output including timestamps and escapes: trailing escape',
    findTool,
    {
      name: 'a.txt',
      paths: ['.'],
      printf: '\\',
    },
    { stdoutContains: '\\' },
  ),
  toolCase(
    'formats printf output including timestamps and escapes: link target',
    findTool,
    {
      name: 'link',
      paths: ['.'],
      printf: '%l\\n',
    },
    { stdoutContains: 'a.txt' },
  ),
];

defineToolCases(
  'find parity predicates',
  setup,
  CASES,
);
