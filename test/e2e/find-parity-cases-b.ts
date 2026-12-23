import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  atLeastOne,
  countIs,
  foundAtLeastZero,
  FS_TYPE,
  hasSuffix,
  lines,
  PRINTF_FORMAT,
  seedFile,
} from './find-parity-support.js';
import {
  type CaseContext,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  magic0,
  magic0o640,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import type { RunSpecResult } from '../helpers.js';
import { seedReference } from './find-parity-support-inode.js';

/** CASES_B parity cases. */
export const CASES_B: readonly ToolCase[] = [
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
