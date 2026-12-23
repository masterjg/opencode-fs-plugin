import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expectResource,
  noExternal,
  runWithBoundary,
} from './security-path-support-gating.js';
import {
  type Fixture,
  isoMtime,
  linkAt,
  type MutationCase,
} from './security-path-support-fixtures.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { touchTool } from '../../src/tools/touch.js';

/**
 * Writes both access and modification times of one path.
 *
 * @param target - Path to update.
 * @param time - Epoch milliseconds to apply.
 */
const setTimes = async function setTimes(target: string, time: number): Promise<void> {
  const date: Date = new Date(time);
  await fs.utimes(
    target,
    date,
    date,
  );
};

/**
 * Creates the in-root touch target with an old timestamp.
 *
 * @param fixture - Test fixture.
 * @returns The target path and original timestamp.
 */
const prepareTouchTarget = async function prepareTouchTarget(
  fixture: DeepReadonly<Fixture>,
): Promise<{ old: number; target: string }> {
  const target: string = path.join(fixture.root, 'target');
  await fs.writeFile(target, 'x');
  const old: number = new Date('2020-01-02T03:04:05Z').getTime();
  await setTimes(target, old);
  return { old, target };
};

/**
 * Follows an in-root touch symlink and checks the requested resource.
 *
 * @param fixture - Test fixture.
 * @param target - In-root target path.
 */
const expectInRootTouch = async function expectInRootTouch(
  fixture: DeepReadonly<Fixture>,
  target: string,
): Promise<void> {
  await linkAt(
    fixture,
    'in-link',
    target,
  );
  const followed: GatedRun = await runWithBoundary(
    touchTool,
    { date: '@1000000000', paths: ['in-link'] },
    fixture,
  );
  expect(await isoMtime(target)).toBe('2001-09-09T01:46:40.000Z');
  noExternal(followed);
  expectResource(
    followed,
    'fs_touch',
    'target',
  );
};

/**
 * Checks touch references are gated before and after denial.
 *
 * @param fixture - Test fixture.
 * @param target - In-root target path.
 * @param old - Original target timestamp.
 */
const expectTouchReference = async function expectTouchReference(
  fixture: DeepReadonly<Fixture>,
  target: string,
  old: number,
): Promise<void> {
  await setTimes(target, old);
  const referenceTime: number = new Date('2019-05-06T07:08:09Z').getTime();
  await setTimes(fixture.external, referenceTime);
  await linkAt(fixture, 'reference');
  await runWithBoundary(
    touchTool,
    { paths: ['target'], reference: 'reference' },
    fixture,
    fixture.outside,
  );
  expect(await isoMtime(target)).toBe(new Date(old).toISOString());
  await runWithBoundary(
    touchTool,
    { paths: ['target'], reference: 'reference' },
    fixture,
  );
  expect(await isoMtime(target)).toBe(new Date(referenceTime).toISOString());
};

export const MUTATION_CASES_F: readonly MutationCase[] = [
  [
    'follows an in-root touch symlink and gates touch references',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const { old, target } = await prepareTouchTarget(fixture);
      await expectInRootTouch(
        fixture,
        target,
      );
      await expectTouchReference(
        fixture,
        target,
        old,
      );
    },
  ],
];
