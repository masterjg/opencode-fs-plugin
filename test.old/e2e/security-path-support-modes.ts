import * as fs from 'node:fs/promises';
import {
  type Before,
  expectUnchanged,
  type FixtureView,
  modeOf,
} from './security-path-support-fixtures.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { runWithBoundary } from './security-path-support-gating.js';
import { truncateTool } from '../../src/tools/truncate.js';

export type ModeRunner = (input: unknown, after: number) => Promise<GatedRun>;

/** Builds a chmod runner for one target and denial boundary. */
export const modeAt = (
  fixture: FixtureView,
  targetAndBoundary: readonly [string, string],
): ModeRunner => async function runModeChange(input: unknown, after: number): Promise<GatedRun> {
  const [target, boundary] = targetAndBoundary;
  const before: number = await modeOf(target);
  await runWithBoundary(fixture, boundary)(chmodTool, input);
  expect(await modeOf(target)).toBe(before);
  const run: GatedRun = await runWithBoundary(fixture)(chmodTool, input);
  expect(await modeOf(target)).toBe(after);
  return run;
};

/** Exercises a denied and an allowed truncate through an external reference. */
export const expectReferenceTruncate = async function expectReferenceTruncate(
  fixture: FixtureView,
  [
    before,
    after,
    local,
  ]: readonly [
    Before,
    number,
    string,
  ],
): Promise<GatedRun> {
  const input = { paths: ['local'], reference: 'reference' };
  await runWithBoundary(fixture, fixture.outside)(truncateTool, input);
  await expectUnchanged(local, [before, ['size', 'mtimeMs']]);
  const run: GatedRun = await runWithBoundary(fixture)(truncateTool, input);
  const stats = await fs.stat(local);
  expect(stats.size).toBe(after);
  return run;
};
