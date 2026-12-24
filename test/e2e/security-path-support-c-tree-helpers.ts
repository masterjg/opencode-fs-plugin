import * as fs from 'node:fs/promises';
import { expectReferenceTruncate, modeAt } from './security-path-support-modes.js';
import { expectResource, runWithBoundary } from './security-path-support-gating.js';
import {
  expectUnchanged,
  type FixtureView,
  isoMtime,
  linkTo,
  type Task,
} from './security-path-support-fixtures.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { mv } from '../magic-numbers.js';
import type { Stats } from 'node:fs';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

const expectAliasTreeChmod = async function expectAliasTreeChmod(fixture: FixtureView): Promise<void> {
  await linkTo(fixture, ['alias', fixture.tree]);
  const change = modeAt(fixture, [fixture.tree, fixture.tree]);
  const run: GatedRun = await change({ mode: '750', paths: ['alias'] }, mv('magic0o750'));
  expectResource(run, ['fs_chmod', fixture.tree]);
};

/** Checks directory-target and reference chmod mutations. */
export const expectDirectoryModes = async (fixture: FixtureView, local: string): Promise<void> => {
  await expectAliasTreeChmod(fixture);
  await linkTo(fixture, ['reference', fixture.tree]);
  const change = modeAt(fixture, [local, fixture.outside]);
  await change({ paths: ['local'], reference: 'reference' }, mv('magic0o750'));
};

/** Checks truncate against a directory target and reference boundary. */
export const expectTreeReferenceBoundaries = async function expectTreeReferenceBoundaries({
  fixture,
  local,
}: {
  readonly fixture: FixtureView;
  readonly local: string;
}): Task {
  const treeBefore: Stats = await fs.lstat(fixture.tree);
  await runWithBoundary(fixture, fixture.tree)(truncateTool, { paths: ['alias'], size: '1' });
  await expectUnchanged(fixture.tree, [treeBefore, ['mode', 'size']]);
  const treeSize: number = (await fs.lstat(fixture.tree)).size;
  const localBefore: Stats = await fs.lstat(local);
  await expectReferenceTruncate(fixture, [
    localBefore,
    treeSize,
    local,
  ]);
};

const prepareTreeTouch = async function prepareTreeTouch(
  fixture: FixtureView,
  local: string,
): Promise<{ localTime: string; treeTime: Date }> {
  const touchBefore: Stats = await fs.lstat(fixture.tree);
  await runWithBoundary(fixture, fixture.tree)(touchTool, { paths: ['alias'] });
  await expectUnchanged(fixture.tree, [touchBefore, ['mtimeMs', 'atimeMs']]);
  const treeTime: Date = new Date('2018-04-03T02:01:00Z');
  await fs.utimes(
    fixture.tree,
    treeTime,
    treeTime,
  );
  const localTime: string = await isoMtime(local);
  return { localTime, treeTime };
};

/** Checks touch against a directory target and reference boundary. */
export const expectTreeTouchBoundaries = async function expectTreeTouchBoundaries(options: {
  readonly fixture: FixtureView;
  readonly local: string;
}): Task {
  const { fixture, local } = options;
  const { localTime, treeTime } = await prepareTreeTouch(fixture, local);
  const input = { paths: ['local'], reference: 'reference' };
  await runWithBoundary(fixture, fixture.outside)(touchTool, input);
  expect(await isoMtime(local)).toBe(localTime);
  await runWithBoundary(fixture)(touchTool, input);
  expect(await isoMtime(local)).toBe(treeTime.toISOString());
};
