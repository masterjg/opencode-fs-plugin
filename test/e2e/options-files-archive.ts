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
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import {
  namedKey130,
  namedKey164,
  namedKey68,
} from '../named-keys.js';
import { expect } from 'vitest';
import { mktempTool } from '../../src/tools/mktemp.js';
import { pathExists } from '../helpers.js';
import { runtimeEnv } from '../setup-runtime.js';
import { trashTool } from '../../src/tools/trash.js';

export const ARCHIVE_TABLES: readonly Table[] = [
  [
    'gzip, mktemp and trash cover force, suffix and collisions',
    async (): Promise<CaseContext> => await fixture({ alpha: 'a' }),
    [
      toolCase(
        'keeps the source file',
        gzipTool,
        { keep: true, paths: ['alpha'] },
        {},
      ),
      toolCase(
        'overwrites an existing archive with force',
        gzipTool,
        { force: true, paths: ['alpha'] },
        {
          before: async ({ root }): Promise<void> => {
            await seed(root, { [namedKey68]: 'old' });
          },
        },
      ),
      toolCase(
        'rejects gzip without paths',
        gzipTool,
        {},
        'invalid',
      ),
      toolCase(
        'rejects gunzip without paths',
        gunzipTool,
        {},
        'invalid',
      ),
      toolCase(
        'resolves trash collisions',
        trashTool,
        { paths: ['one/same', 'two/same'] },
        {
          before: async ({ root }): Promise<void> => {
            runtimeEnv().XDG_DATA_HOME = path.join(root, 'data');
            await seed(root, { [namedKey130]: '1', [namedKey164]: '2' });
          },
          check: async (result, { root }): Promise<void> => {
            expect(result).toBeDefined();
            expect((await fs.readdir(path.join(root, 'data/Trash/files'))).sort()).toEqual(['same', 'same.1']);
          },
        },
      ),
      toolCase(
        'creates a suffixed temporary file',
        mktempTool,
        {
          suffix: '.suf',
          template: 'x.XXX',
          tmpdir: '.',
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).toContain('.suf');
          },
        },
      ),
      toolCase(
        'creates a temporary directory',
        mktempTool,
        {
          directory: true,
          template: 'd.XXX',
          tmpdir: '.',
        },
        {
          check: async (result): Promise<void> => {
            expect(await pathExists(result.result.stdout.toString().trim())).toBe(true);
          },
        },
      ),
      toolCase(
        'rejects a template without a random run',
        mktempTool,
        { template: 'bad', tmpdir: '.' },
        'invalid',
      ),
    ],
  ],
];
