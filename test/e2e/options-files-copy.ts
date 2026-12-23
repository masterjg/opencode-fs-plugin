import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  toolCase,
} from '../cases.js';
import {
  fixture,
  seed,
  type Table,
} from './options-support.js';
import { cpTool } from '../../src/tools/cp.js';
import { magic10000 } from '../magic-numbers.js';
import { mvTool } from '../../src/tools/mv.js';

export const COPY_TABLES: readonly Table[] = [
  [
    'cp and mv cover verbose, noClobber, update and errors',
    async (): Promise<CaseContext> => await fixture({
      alpha: 'a',
      bravo: 'b',
      echo: 'e',
      foxtrot: 'f',
    }),
    [
      toolCase(
        'cp reports verbose copies',
        cpTool,
        {
          destination: 'charlie',
          sources: ['alpha'],
          verbose: true,
        },
        { stdoutContains: '->' },
      ),
      toolCase(
        'cp requires a destination directory for multiple sources',
        cpTool,
        { destination: 'missing', sources: ['alpha', 'bravo'] },
        'not-directory',
      ),
      toolCase(
        'cp rejects copying a file onto itself',
        cpTool,
        { destination: 'alpha', sources: ['alpha'] },
        'invalid',
      ),
      toolCase(
        'mv reports verbose moves',
        mvTool,
        {
          destination: 'delta',
          sources: ['alpha'],
          verbose: true,
        },
        { stdoutContains: '->' },
      ),
      toolCase(
        'mv keeps both files with noClobber',
        mvTool,
        {
          destination: 'foxtrot',
          noClobber: true,
          sources: ['echo'],
        },
        { exists: [{ path: 'echo', value: true }] },
      ),
      toolCase(
        'mv requires a destination directory for multiple sources',
        mvTool,
        { destination: 'missing-dest', sources: ['echo', 'foxtrot'] },
        'not-directory',
      ),
      toolCase(
        'mv skips older sources with update',
        mvTool,
        {
          destination: 'new',
          sources: ['delta'],
          update: true,
        },
        {
          before: async ({ root }): Promise<void> => {
            await seed(root, { delta: 'd', new: 'new' });
            await fs.utimes(
              path.join(root, 'new'),
              new Date(),
              new Date(Date.now() + magic10000),
            );
          },
          exists: [{ path: 'delta', value: true }],
        },
      ),
      toolCase(
        'rejects moving a file onto itself',
        mvTool,
        { destination: 'delta', sources: ['delta'] },
        {
          before: async ({ root }): Promise<void> => {
            await seed(root, { delta: 'd' });
          },
          error: 'invalid',
        },
      ),
    ],
  ],
];
