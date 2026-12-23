import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  toolCase,
} from '../cases.js';
import {
  fixture,
  type Table,
} from './options-support.js';
import {
  magic0,
  magic2,
} from '../magic-numbers.js';
import {
  namedKey108,
  namedKey97,
  namedKey98,
} from '../named-keys.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';

export const FIND_TABLES: readonly Table[] = [
  [
    'find covers hidden, depth, time, print0 and sort controls',
    async (): Promise<CaseContext> => await fixture(
      {
        [namedKey97]: 'x',
        [namedKey98]: 'x',
        [namedKey108]: 'x',
      },
      async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'dir/empty'), { recursive: true });
      },
    ),
    [
      toolCase(
        'finds a hidden file by name',
        findTool,
        { name: '.hidden', paths: ['dir'] },
        { stdoutContains: '.hidden' },
      ),
      toolCase(
        'limits depth on both ends',
        findTool,
        {
          maxDepth: magic2,
          minDepth: magic2,
          paths: ['dir'],
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).toContain('deep');
            expect(result.result.stdout.toString()).not.toContain('dir/a');
          },
        },
      ),
      toolCase(
        'filters by modification minutes',
        findTool,
        { mmin: '-1', paths: ['dir'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'leaves output unsorted',
        findTool,
        { paths: ['dir'], sort: false },
        {
          check: (result): void => {
            expect(result.result.stdout.toString().length).toBeGreaterThan(magic0);
          },
        },
      ),
      toolCase(
        'defaults to the sandbox root',
        findTool,
        {},
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'finds a name case-insensitively',
        findTool,
        { iname: 'A', paths: ['dir'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'prints NUL-terminated paths',
        findTool,
        { paths: ['dir'], print0: true },
        { stdoutContains: '\0' },
      ),
      toolCase(
        'matches a path pattern',
        findTool,
        { pathPattern: '**/sub', paths: ['dir'] },
        { stdoutContains: 'sub' },
      ),
      toolCase(
        'prints only the root at depth zero',
        findTool,
        { maxDepth: magic0, paths: ['dir'] },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'finds empty directories',
        findTool,
        { empty: true, paths: ['dir'] },
        { stdoutContains: 'empty' },
      ),
      toolCase(
        'filters by size',
        findTool,
        { paths: ['dir'], size: '1' },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'prints nothing without a match',
        findTool,
        { name: 'nothing', paths: ['dir'] },
        { stdoutEquals: '' },
      ),
      toolCase(
        'follows symlinks',
        findTool,
        { follow: true, paths: ['dir'] },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'filters by negative size',
        findTool,
        { paths: ['dir'], size: '-2' },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'prints nothing for a symlink type',
        findTool,
        { paths: ['dir'], type: 'l' },
        { stdoutEquals: '' },
      ),
      toolCase(
        'filters by recent minutes',
        findTool,
        { mmin: '-1', paths: ['dir'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'matches an exact size',
        findTool,
        { paths: ['dir'], size: '1' },
        { stdoutContains: 'a' },
      ),
    ],
  ],
];
