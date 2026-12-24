import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import { installMutationRuntime, mutationState } from './fs-mutation-support-runtime.js';
import { intactReferent, sameContents } from './fs-mutation-support-asserts.js';
import {
  type MutationRun,
  read,
  seed,
  seeded,
  setup,
} from './fs-mutation-support-fixtures.js';
import type { BeforeHook } from '../case-builder.js';
import { defineFixtureSuite } from './edge-suite.js';
import { defineRejectSuite } from './fs-mutation-support-tables.js';
import { NUMBER_120000 } from '../../src/core/numbers.js';
import { pathExists } from '../helpers.js';
import { Q1 } from './fs-mutation-support-mv.test-data-1.js';
import { Q2 } from './fs-mutation-support-mv.test-data-2.js';
import { withProperty } from '../values.js';

aroundEach(installMutationRuntime);

const casesBefore: readonly BeforeHook[] = [
  seeded({ dangling: { symlink: 'missing-target' } }),
  seeded({ alpha: 'a', beta: 'b' }),
  async function renameFailure({ root }): Promise<void> {
    mutationState().renameError = true;
    await seed(root, { dest: 'old', source: 'new' });
  },
];
defineFixtureSuite(Q1, { before: casesBefore, setup });

/** Sets both timestamps for each relative path below a root. */
const stampTimes = async function stampTimes(root: string, relatives: readonly string[], time: number): Promise<void> {
  await Promise.all(relatives.map(async (relative: string): Promise<void> => {
    const date: Date = new Date(time);
    await fs.utimes(
      path.join(root, relative),
      date,
      date,
    );
  }));
};

const beforeHooks: readonly MutationRun[] = [
  seeded({ link: { symlink: 'target' }, target: 'keep' }),
  seeded({
    ...{ ...withProperty('dest/source', null), ...withProperty('dest/source/keep', 'keep') },
    ...{ ...withProperty('source/inside', 'inside'), source: null },
  }),
  async function symlinkDestination({ root, outside }): Promise<void> {
    mutationState().renameError = true;
    const victim: string = path.join(outside, 'victim');
    await fs.writeFile(victim, 'victim');
    await seed(root, { destlink: { symlink: victim }, source: 'source' });
  },
  async function racedDestination({ root }): Promise<void> {
    mutationState().renameError = true;
    mutationState().beforeRename = async (source: string, target: string): Promise<void> => {
      expect(source).toBeDefined();
      await fs.writeFile(target, 'raced');
    };
    await seed(root, { source: 'source' });
  },
  async function partialDestination({ root }): Promise<void> {
    await seed(root, {
      ...{ ...withProperty('dest/src/sub', null), ...withProperty('dest/src/sub/a', 'dest-a') },
      ...{ ...withProperty('src/sub', null), ...withProperty('src/sub/a', 'source-a') },
      ...{ ...withProperty('src/sub/b', 'source-b') },
    });
    const future: number = Date.now() + NUMBER_120000;
    await stampTimes(
      root,
      [
        'dest/src/sub/a',
        'src',
        'src/sub',
      ],
      future,
    );
    mutationState().renameError = true;
  },
  async function destinationUnderSource({ root }): Promise<void> {
    mutationState().renameError = true;
    await seed(root, { ...withProperty('src/file', 'keep'), src: null });
  },
];

const verifyHooks: readonly MutationRun[] = [
  intactReferent,
  sameContents({ ...withProperty('dest/source/keep', 'keep'), ...withProperty('source/inside', 'inside') }),
  async function verifySymlinkCase({ root, outside }): Promise<void> {
    expect(await read(root, 'source')).toBe('source');
    expect(await read(outside, 'victim')).toBe('victim');
  },
  sameContents({ dest: 'raced', source: 'source' }),
  sameContents({
    ...{ ...withProperty('dest/src/sub/a', 'dest-a'), ...withProperty('src/sub/a', 'source-a') },
    ...{ ...withProperty('src/sub/b', 'source-b') },
  }),
  async function verifyNestedCase({ root }): Promise<void> {
    expect(await read(root, 'src/file')).toBe('keep');
    expect(await pathExists(path.join(root, 'src/moved'))).toBe(false);
  },
];

defineRejectSuite([Q2, { before: beforeHooks, verify: verifyHooks }]);
