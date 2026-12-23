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
import { chmodTool } from '../../src/tools/chmod.js';
import { lnTool } from '../../src/tools/ln.js';

export const LINK_TABLES: readonly Table[] = [
  [
    'ln and chmod cover multi-source, force, relative and no-follow errors',
    async (): Promise<CaseContext> => await fixture({ alpha: 'a', bravo: 'b' }, async ({ root }): Promise<void> => {
      await fs.mkdir(path.join(root, 'dest'));
      await fs.symlink('alpha', path.join(root, 'link'));
    }),
    [
      toolCase(
        'links multiple sources into a directory',
        lnTool,
        {
          destination: 'dest',
          sources: ['alpha', 'bravo'],
          symbolic: true,
        },
        { exists: [{ path: 'dest/alpha', value: true }] },
      ),
      toolCase(
        'requires a destination directory for multiple sources',
        lnTool,
        { destination: 'missing-dest', sources: ['alpha', 'bravo'] },
        'not-directory',
      ),
      toolCase(
        'creates a hard link without following',
        lnTool,
        {
          destination: 'hard',
          noDereference: true,
          sources: ['alpha'],
        },
        {},
      ),
      toolCase(
        'forces a hard link over an existing entry',
        lnTool,
        {
          destination: 'hard',
          force: true,
          noDereference: true,
          sources: ['alpha'],
        },
        {
          before: async ({ root }): Promise<void> => {
            await fs.link(path.join(root, 'alpha'), path.join(root, 'hard'));
          },
        },
      ),
      toolCase(
        'creates a relative symbolic link',
        lnTool,
        {
          destination: 'rel',
          relative: true,
          sources: ['alpha'],
          symbolic: true,
        },
        {},
      ),
      toolCase(
        'changes a regular file mode without following',
        chmodTool,
        {
          mode: '600',
          noDereference: true,
          paths: ['alpha'],
        },
        {},
      ),
      toolCase(
        'rejects no-follow chmod on a symlink',
        chmodTool,
        {
          mode: '600',
          noDereference: true,
          paths: ['link'],
        },
        'unsupported',
      ),
      toolCase(
        'changes modes silently',
        chmodTool,
        {
          mode: '600',
          paths: ['alpha'],
          silent: true,
        },
        {},
      ),
      toolCase(
        'reports changed modes',
        chmodTool,
        {
          changes: true,
          mode: '600',
          paths: ['alpha'],
        },
        {},
      ),
      toolCase(
        'leaves an unchanged mode alone',
        chmodTool,
        {
          changes: true,
          mode: '644',
          paths: ['alpha'],
        },
        {},
      ),
      toolCase(
        'changes modes recursively',
        chmodTool,
        {
          mode: '600',
          paths: ['alpha'],
          recursive: true,
        },
        {},
      ),
    ],
  ],
];
