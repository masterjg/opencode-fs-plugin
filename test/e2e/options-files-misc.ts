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
import { duTool } from '../../src/tools/du.js';
import { findTool } from '../../src/tools/find.js';
import { magic1 } from '../magic-numbers.js';
import { runSpec } from '../helpers.js';
import { sortTool } from '../../src/tools/sort.js';
import { statTool } from '../../src/tools/stat.js';
import { tailTool } from '../../src/tools/tail.js';
import { tarTool } from '../../src/tools/tar.js';
import { touchTool } from '../../src/tools/touch.js';
import { trTool } from '../../src/tools/tr.js';
import { uniqTool } from '../../src/tools/uniq.js';

export const MISC_TABLES: readonly Table[] = [
  [
    'covers remaining path, format and error branches',
    async (): Promise<CaseContext> => await fixture(
      {
        a2: 'a',
        alpha: 'a',
        exact: 'x',
        text: 'b\na\nb\n',
      },
      async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'archive'));
        await fs.link(path.join(root, 'alpha'), path.join(root, 'hard'));
      },
    ),
    [
      toolCase(
        'sorts a file',
        sortTool,
        { paths: ['text'] },
        { stdoutEquals: 'a\nb\nb\n' },
      ),
      toolCase(
        'passes duplicate lines through uniq',
        uniqTool,
        { paths: ['text'] },
        { stdoutEquals: 'b\na\nb\n' },
      ),
      toolCase(
        'translates a file',
        trTool,
        {
          paths: ['text'],
          set1: 'a',
          set2: 'x',
        },
        { stdoutContains: 'x' },
      ),
      toolCase(
        'accepts a literal bracket',
        trTool,
        { set1: '[', set2: 'x' },
        { stdin: '[\n', stdoutEquals: 'x\n' },
      ),
      toolCase(
        'translates a carriage return',
        trTool,
        { set1: '\\r', set2: 'X' },
        { stdin: 'a\r', stdoutContains: 'X' },
      ),
      toolCase(
        'touches an epoch timestamp',
        touchTool,
        { date: '@0', paths: ['exact'] },
        {},
      ),
      toolCase(
        'rejects a malformed date',
        touchTool,
        { date: '@bad', paths: ['exact'] },
        'invalid',
      ),
      toolCase(
        'prints a literal percent',
        statTool,
        { format: '%', paths: ['exact'] },
        { stdoutEquals: '%' },
      ),
      toolCase(
        'labels verbose tails',
        tailTool,
        {
          lines: magic1,
          paths: ['alpha', 'a2'],
          verbose: true,
        },
        { stdoutContains: '==>' },
      ),
      toolCase(
        'reports usage for a hard-linked file',
        duTool,
        { all: true, paths: ['alpha'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'filters by exact age',
        findTool,
        { mtime: '0', paths: ['alpha'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'creates an archive',
        tarTool,
        {
          archive: 'archive.tar',
          mode: 'create',
          paths: ['archive'],
        },
        {},
      ),
      toolCase(
        'extracts an archive',
        tarTool,
        {
          archive: 'archive.tar',
          directory: 'newdir',
          mode: 'extract',
        },
        {
          before: async ({ sb }): Promise<void> => {
            await runSpec(
              tarTool,
              {
                archive: 'archive.tar',
                mode: 'create',
                paths: ['archive'],
              },
              sb,
            );
          },
          exists: [{ path: 'newdir/archive', value: true }],
        },
      ),
    ],
  ],
];
