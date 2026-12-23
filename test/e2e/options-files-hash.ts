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
  magic1,
  magic2,
} from '../magic-numbers.js';
import { dfTool } from '../../src/tools/df.js';
import { duTool } from '../../src/tools/du.js';
import { expect } from 'vitest';
import { hashTool } from '../../src/tools/hash.js';
import { namedKey98 } from '../named-keys.js';

export const HASH_TABLES: readonly Table[] = [
  [
    'hash, du and df cover multiple paths and flags',
    async (): Promise<CaseContext> => await fixture({
      alpha: 'a',
      bravo: 'b',
      [namedKey98]: 'a',
    }),
    [
      toolCase(
        'hashes every file',
        hashTool,
        { algorithm: 'sha512', files: ['alpha', 'bravo'] },
        {
          check: (result): void => {
            expect(result.result.stdout.toString().split('\n')
              .filter(Boolean)).toHaveLength(magic2);
          },
        },
      ),
      toolCase(
        'reports file usage',
        duTool,
        {
          human: true,
          paths: ['alpha'],
          total: true,
        },
        { stdoutContains: 'alpha' },
      ),
      toolCase(
        'reports recursive usage',
        duTool,
        {
          all: true,
          follow: true,
          maxDepth: magic1,
          paths: ['dir'],
        },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'reports inode usage',
        dfTool,
        { inodes: true, printType: true },
        { stdoutContains: 'Inodes' },
      ),
      toolCase(
        'reports filesystem usage',
        dfTool,
        {},
        { stdoutContains: 'Filesystem' },
      ),
      toolCase(
        'reports default usage',
        duTool,
        {},
        {
          check: (result): void => {
            expect(result.result.stdout.toString().length).toBeGreaterThan(magic0);
          },
        },
      ),
      toolCase(
        'stays on one filesystem',
        duTool,
        { oneFileSystem: true, paths: ['.'] },
        { stdoutContains: '.' },
      ),
      toolCase(
        'prints nothing for an empty path list',
        duTool,
        { paths: [] },
        { stdoutEquals: '' },
      ),
    ],
  ],
];
