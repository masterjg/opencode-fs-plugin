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
import { expect } from 'vitest';
import { lsTool } from '../../src/tools/ls.js';
import { magic0o755 } from '../magic-numbers.js';
import { namedKey0 } from '../named-keys.js';
import { statTool } from '../../src/tools/stat.js';

export const LS_TABLES: readonly Table[] = [
  [
    'ls covers hidden, sort, recursive, links and type markers',
    async (): Promise<CaseContext> => await fixture(
      {
        alpha: 'a',
        [namedKey0]: 'h',
        run: 'x',
      },
      async ({ root }): Promise<void> => {
        await fs.chmod(path.join(root, 'run'), magic0o755);
        await fs.mkdir(path.join(root, 'dir'));
        await fs.symlink('alpha', path.join(root, 'link'));
      },
    ),
    [
      toolCase(
        'lists almost all entries',
        lsTool,
        { almostAll: true, sortBy: 'none' },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).toContain('.hidden');
            expect(result.result.stdout.toString()).not.toContain(' .');
          },
        },
      ),
      toolCase(
        'marks entry types',
        lsTool,
        { classify: true, long: true },
        {
          check: (result): void => {
            const stdout: string = result.result.stdout.toString();
            for (const marker of [
              'link@',
              'dir/',
              'run*',
            ]) {
              expect(stdout).toContain(marker);
            }
          },
        },
      ),
      toolCase(
        'recurses into directories',
        lsTool,
        { all: true, recursive: true },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'lists a directory itself',
        lsTool,
        { directory: true, paths: ['dir'] },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'sorts by time',
        lsTool,
        { sortBy: 'time' },
        { stdoutContains: 'alpha' },
      ),
      toolCase(
        'shows inode numbers',
        lsTool,
        { inode: true },
        { stdoutContains: 'alpha' },
      ),
    ],
  ],
  [
    'stat covers follow, escapes and filesystem output',
    async (): Promise<CaseContext> => await fixture({ alpha: 'x' }, async ({ root }): Promise<void> => {
      await fs.symlink('alpha', path.join(root, 'link'));
    }),
    [
      toolCase(
        'follows a symlink',
        statTool,
        { follow: true, paths: ['link'] },
        { stdoutContains: 'regular file' },
      ),
      toolCase(
        'interprets format escapes',
        statTool,
        { format: '\\n\\t\\\\%n', paths: ['alpha'] },
        { stdoutContains: '\n\t\\alpha' },
      ),
      toolCase(
        'prints filesystem information',
        statTool,
        { filesystem: true, paths: ['alpha'] },
        { stdoutContains: 'Inodes' },
      ),
    ],
  ],
];
