import * as fs from 'node:fs/promises';
import {
  expectResource,
  runWithBoundary,
} from './security-path-support-gating.js';
import {
  expectUnchanged,
  type Fixture,
  isoMtime,
  linkAt,
} from './security-path-support-fixtures.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { expectReferenceTruncate } from './security-path-support-modes.js';
import type { GatedRun } from '../gated.js';
import { magic0o750 } from '../magic-numbers.js';
import { runModeChange } from './security-path-support-c-helpers.js';
import type { Stats } from 'node:fs';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

type FixtureView = DeepReadonly<Fixture>;
type Task = Promise<void>;

/**
 * Checks an alias chmod through a directory target boundary.
 *
 * @param fixture - Test fixture.
 */
const expectAliasTreeChmod = async function expectAliasTreeChmod(fixture: FixtureView): Promise<void> {
  await linkAt(
    fixture,
    'alias',
    fixture.tree,
  );
  const chmodAllowed: GatedRun = await runModeChange(
    fixture,
    fixture.tree,
    fixture.tree,
    { mode: '750', paths: ['alias'] },
    magic0o750,
  );
  expectResource(
    chmodAllowed,
    'fs_chmod',
    fixture.tree,
  );
};

/**
 * Checks directory-target and reference chmod mutations.
 *
 * @param fixture - Test fixture.
 * @param local - Local reference file path.
 */
export const expectDirectoryModes = async function expectDirectoryModes(
  fixture: FixtureView,
  local: string,
): Task {
  await expectAliasTreeChmod(fixture);
  await linkAt(
    fixture,
    'reference',
    fixture.tree,
  );
  await runModeChange(
    fixture,
    local,
    fixture.outside,
    { paths: ['local'], reference: 'reference' },
    magic0o750,
  );
};

/**
 * Confirms truncating a directory target is denied and returns its size.
 *
 * @param fixture - Test fixture.
 * @returns The unchanged tree size.
 */
const treeSizeAfterDeniedTruncate = async function treeSizeAfterDeniedTruncate(
  fixture: FixtureView,
): Promise<number> {
  const treeBefore: Stats = await fs.lstat(fixture.tree);
  await runWithBoundary(
    truncateTool,
    { paths: ['alias'], size: '1' },
    fixture,
    fixture.tree,
  );
  await expectUnchanged(
    fixture.tree,
    treeBefore,
    ['mode', 'size'],
  );
  return (await fs.lstat(fixture.tree)).size;
};

/**
 * Checks truncate against a directory target and reference boundary.
 *
 * @param fixture - Test fixture.
 * @param local - Local reference file path.
 */
export const expectTreeReferenceBoundaries = async function expectTreeReferenceBoundaries(
  fixture: FixtureView,
  local: string,
): Task {
  const treeSize: number = await treeSizeAfterDeniedTruncate(fixture);
  const localBefore: Stats = await fs.lstat(local);
  await expectReferenceTruncate({
    after: treeSize,
    before: localBefore,
    fixture,
    local,
  });
};

/**
 * Confirms touch on a directory target is denied and prepares the times.
 *
 * @param fixture - Test fixture.
 * @param local - Local reference file path.
 * @returns The local ISO mtime and new tree time.
 */
const prepareTreeTouch = async function prepareTreeTouch(
  fixture: FixtureView,
  local: string,
): Promise<{ localTime: string; treeTime: Date }> {
  const touchBefore: Stats = await fs.lstat(fixture.tree);
  await runWithBoundary(
    touchTool,
    { paths: ['alias'] },
    fixture,
    fixture.tree,
  );
  await expectUnchanged(
    fixture.tree,
    touchBefore,
    ['mtimeMs', 'atimeMs'],
  );
  const treeTime: Date = new Date('2018-04-03T02:01:00Z');
  await fs.utimes(
    fixture.tree,
    treeTime,
    treeTime,
  );
  const localTime: string = await isoMtime(local);
  return { localTime, treeTime };
};

/**
 * Checks touch against a directory target and reference boundary.
 *
 * @param options - Fixture and local reference path.
 */
export const expectTreeTouchBoundaries = async function expectTreeTouchBoundaries(
  options: DeepReadonly<{ fixture: FixtureView; local: string }>,
): Task {
  const { fixture, local } = options;
  const { localTime, treeTime } = await prepareTreeTouch(fixture, local);
  await runWithBoundary(
    touchTool,
    { paths: ['local'], reference: 'reference' },
    fixture,
    fixture.outside,
  );
  expect(await isoMtime(local)).toBe(localTime);
  await runWithBoundary(
    touchTool,
    { paths: ['local'], reference: 'reference' },
    fixture,
  );
  expect(await isoMtime(local)).toBe(treeTime.toISOString());
};
