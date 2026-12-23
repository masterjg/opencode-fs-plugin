import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import { installMutationRuntime, mutationState } from './fs-mutation-support-runtime.js';
import { intactReferent, sameContents } from './fs-mutation-support-asserts.js';
import {
  namedKey149,
  namedKey151,
  namedKey152,
  namedKey153,
  namedKey154,
  namedKey89,
  namedKey90,
  namedKey93,
  namedKey94,
} from '../named-keys.js';
import { read, seed } from './fs-mutation-support-fixtures.js';
import { defineTableGroups } from './fs-mutation-support-tables.js';
import { magic120000 } from '../magic-numbers.js';
import { mvTool } from '../../src/tools/mv.js';
import { pathExists } from '../helpers.js';
import { toolCase } from '../cases.js';

aroundEach(installMutationRuntime);

defineTableGroups([
  {
    cases: [
      toolCase(
        'moves a dangling symlink without a referent check',
        mvTool,
        { destination: 'moved', sources: ['dangling'] },
        {
          before: async ({ root }): Promise<void> => await seed(root, { dangling: { symlink: 'missing-target' } }),
          exists: [{ path: 'dangling', value: false }],
          symlink: { path: 'moved', target: 'missing-target' },
        },
      ),
      toolCase(
        'still replaces an existing file with force',
        mvTool,
        {
          destination: 'beta',
          force: true,
          sources: ['alpha'],
        },
        {
          before: async ({ root }): Promise<void> => await seed(root, { alpha: 'a', beta: 'b' }),
          exists: [{ path: 'alpha', value: false }],
          file: { content: 'a', path: 'beta' },
        },
      ),
      toolCase(
        'completes a mocked cross-device move onto a regular destination',
        mvTool,
        { destination: 'dest', sources: ['source'] },
        {
          before: async ({ root }): Promise<void> => {
            mutationState().renameError = true;
            await seed(root, { dest: 'old', source: 'new' });
          },
          exists: [{ path: 'source', value: false }],
          file: { content: 'new', path: 'dest' },
        },
      ),
    ],
    title: 'mv destination hardening',
  },
  {
    rejects: [
      {
        before: async ({ root }): Promise<void> => await seed(root, { link: { symlink: 'target' }, target: 'keep' }),
        code: 'invalid',
        input: { destination: 'target', sources: ['link'] },
        name: 'rejects moving a symlink onto its referent',
        spec: mvTool,
        verify: intactReferent,
      },
      {
        before: async ({ root }): Promise<void> => await seed(root, {
          [namedKey89]: null,
          [namedKey90]: 'keep',
          [namedKey149]: 'inside',
          source: null,
        }),
        code: 'not-empty',
        input: {
          destination: 'dest',
          force: true,
          sources: ['source'],
        },
        name: 'fails instead of deleting a nonempty destination directory',
        spec: mvTool,
        verify: sameContents({ [namedKey90]: 'keep', [namedKey149]: 'inside' }),
      },
      {
        before: async ({ root, outside }): Promise<void> => {
          mutationState().renameError = true;
          await fs.writeFile(path.join(outside, 'victim'), 'victim');
          await seed(root, { destlink: { symlink: path.join(outside, 'victim') }, source: 'source' });
        },
        code: 'invalid',
        input: { destination: 'destlink', sources: ['source'] },
        name: 'refuses a cross-device move onto a destination symlink',
        spec: mvTool,
        verify: async ({ root, outside }): Promise<void> => {
          expect(await read(root, 'source')).toBe('source');
          expect(await read(outside, 'victim')).toBe('victim');
        },
      },
      {
        before: async ({ root }): Promise<void> => {
          mutationState().renameError = true;
          mutationState().beforeRename = async (source: string, target: string): Promise<void> => {
            expect(source).toBeDefined();
            await fs.writeFile(target, 'raced');
          };
          await seed(root, { source: 'source' });
        },
        code: 'cross-device',
        input: {
          destination: 'dest',
          noClobber: true,
          sources: ['source'],
        },
        name: 'keeps the source when a cross-device noClobber destination appears during the move',
        spec: mvTool,
        verify: sameContents({ dest: 'raced', source: 'source' }),
      },
      {
        before: async ({ root }): Promise<void> => {
          await seed(root, {
            [namedKey93]: null,
            [namedKey94]: 'dest-a',
            [namedKey152]: null,
            [namedKey153]: 'source-a',
            [namedKey154]: 'source-b',
          });
          const future: Date = new Date(Date.now() + magic120000);
          await fs.utimes(
            path.join(root, 'dest/src/sub/a'),
            future,
            future,
          );
          await fs.utimes(
            path.join(root, 'src'),
            future,
            future,
          );
          await fs.utimes(
            path.join(root, 'src/sub'),
            future,
            future,
          );
          mutationState().renameError = true;
        },
        code: 'cross-device',
        contains: 'partial destination',
        input: {
          destination: 'dest',
          sources: ['src'],
          update: true,
        },
        name: 'keeps a source when a cross-device update skips a nested entry',
        spec: mvTool,
        verify: sameContents({
          [namedKey94]: 'dest-a',
          [namedKey153]: 'source-a',
          [namedKey154]: 'source-b',
        }),
      },
      {
        before: async ({ root }): Promise<void> => {
          mutationState().renameError = true;
          await seed(root, { [namedKey151]: 'keep', src: null });
        },
        code: 'invalid',
        input: { destination: 'src/moved', sources: ['src'] },
        name: 'refuses a destination under the source directory before any fallback',
        spec: mvTool,
        verify: async ({ root }): Promise<void> => {
          expect(await read(root, 'src/file')).toBe('keep');
          expect(await pathExists(path.join(root, 'src/moved'))).toBe(false);
        },
      },
    ],
    title: 'mv destination hardening',
  },
]);
