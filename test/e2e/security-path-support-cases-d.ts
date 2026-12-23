import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type ChownCall,
  chownCallsSince,
  chownMark,
} from './security-path-support-chown.js';
import {
  expectUnchanged,
  type Fixture,
  linkAt,
  type MutationCase,
} from './security-path-support-fixtures.js';
import {
  resourceList,
  runWithBoundary,
} from './security-path-support-gating.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { magic0 } from '../magic-numbers.js';
import type { Stats } from 'node:fs';

type FixtureView = DeepReadonly<Fixture>;

/**
 * Checks ownership fields of the recursive chown targets are unchanged.
 *
 * @param fixture - Test fixture.
 * @param treeBefore - Original tree stats.
 * @param subBefore - Original subdirectory stats.
 * @param fileBefore - Original file stats.
 */
const expectOwnershipUnchanged = async function expectOwnershipUnchanged(
  fixture: FixtureView,
  treeBefore: DeepReadonly<Stats>,
  subBefore: DeepReadonly<Stats>,
  fileBefore: DeepReadonly<Stats>,
): Promise<void> {
  await expectUnchanged(
    fixture.tree,
    treeBefore,
    ['uid', 'gid'],
  );
  await expectUnchanged(
    path.join(fixture.tree, 'sub'),
    subBefore,
    ['uid', 'gid'],
  );
  await expectUnchanged(
    path.join(fixture.tree, 'sub/file'),
    fileBefore,
    ['uid', 'gid'],
  );
};

/**
 * Confirms a denied recursive chown leaves ownership unchanged.
 *
 * @param fixture - Test fixture.
 * @param uid - User id to chown to.
 */
const expectChownDenied = async function expectChownDenied(
  fixture: FixtureView,
  uid: number,
): Promise<void> {
  const treeBefore: Stats = await fs.lstat(fixture.tree);
  const subBefore: Stats = await fs.lstat(path.join(fixture.tree, 'sub'));
  const fileBefore: Stats = await fs.lstat(path.join(fixture.tree, 'sub/file'));
  const deniedMark: number = chownMark();
  await runWithBoundary(
    chownTool,
    {
      paths: ['alias'],
      recursive: true,
      uid,
    },
    fixture,
    fixture.tree,
  );
  expect(chownCallsSince(deniedMark)).toEqual([]);
  await expectOwnershipUnchanged(
    fixture,
    treeBefore,
    subBefore,
    fileBefore,
  );
};

/**
 * Checks the allowed recursive chown calls and requested resources.
 *
 * @param fixture - Test fixture.
 * @param mark - Chown mark captured before the allowed run.
 */
const expectChownCalls = function expectChownCalls(fixture: FixtureView, mark: number): void {
  const calls: ChownCall[] = chownCallsSince(mark);
  expect(calls.every((call: DeepReadonly<ChownCall>): boolean => call.op === 'chown')).toBe(true);
  expect(calls.map((call: DeepReadonly<ChownCall>): string => call.path).sort()).toEqual(
    [
      fixture.tree,
      path.join(fixture.tree, 'sub'),
      path.join(fixture.tree, 'sub/file'),
    ].sort(),
  );
};

/**
 * Confirms an allowed recursive chown requests every target and calls chown.
 *
 * @param fixture - Test fixture.
 * @param uid - User id to chown to.
 */
const expectChownAllowed = async function expectChownAllowed(
  fixture: FixtureView,
  uid: number,
): Promise<void> {
  const allowedMark: number = chownMark();
  const run: GatedRun = await runWithBoundary(
    chownTool,
    {
      paths: ['alias'],
      recursive: true,
      uid,
    },
    fixture,
  );
  const resources: string[] = resourceList(run, 'fs_chown');
  expect(resources).toEqual(
    expect.arrayContaining([
      fixture.tree,
      path.join(fixture.tree, 'sub'),
      path.join(fixture.tree, 'sub/file'),
    ]),
  );
  for (const resource of resources) {
    expect(resource.startsWith('/')).toBe(true);
  }
  expectChownCalls(fixture, allowedMark);
};

export const MUTATION_CASES_D: readonly MutationCase[] = [
  [
    'keeps external provenance through recursive chown',
    async (fixture: FixtureView): Promise<void> => {
      await linkAt(
        fixture,
        'alias',
        fixture.tree,
      );
      const uid: number = process.getuid?.() ?? magic0;
      await expectChownDenied(fixture, uid);
      await expectChownAllowed(fixture, uid);
    },
  ],
];
