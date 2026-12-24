import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  decodeMutationCases,
  type FixtureView,
  isoMtime,
  linkAt,
  linkTo,
  type MutationCase,
} from './security-path-support-fixtures.js';
import {
  expectResource,
  noExternal,
  runWithBoundary,
} from './security-path-support-gating.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { touchTool } from '../../src/tools/touch.js';
import { ZERO } from '../../src/core/numbers.js';

const Q1: unknown = [
  { name: 'follows an in-root touch symlink and gates touch references', run: ZERO },
];

/** Writes both access and modification times of one path. */
const setTimes = async function setTimes(target: string, time: number): Promise<void> {
  const date: Date = new Date(time);
  await fs.utimes(
    target,
    date,
    date,
  );
};

/** Follows an in-root touch symlink and checks the requested resource. */
const followInRoot = async function followInRoot(
  fixture: FixtureView,
  target: string,
): Promise<void> {
  await linkTo(fixture, ['in-link', target]);
  const input = { date: '@1000000000', paths: ['in-link'] };
  const followed: GatedRun = await runWithBoundary(fixture)(touchTool, input);
  expect(await isoMtime(target)).toBe('2001-09-09T01:46:40.000Z');
  noExternal(followed);
  expectResource(followed, ['fs_touch', 'target']);
};

/** Checks touch references are gated before and after denial. */
const checkReferenceTouch = async function checkReferenceTouch(
  fixture: FixtureView,
  target: string,
  old: number,
): Promise<void> {
  await setTimes(target, old);
  const referenceTime: number = new Date('2019-05-06T07:08:09Z').getTime();
  await setTimes(fixture.external, referenceTime);
  await linkAt(fixture, 'reference');
  const input = { paths: ['target'], reference: 'reference' };
  await runWithBoundary(fixture, fixture.outside)(touchTool, input);
  expect(await isoMtime(target)).toBe(new Date(old).toISOString());
  await runWithBoundary(fixture)(touchTool, input);
  expect(await isoMtime(target)).toBe(new Date(referenceTime).toISOString());
};

export const MUTATION_CASES_F: readonly MutationCase[] = decodeMutationCases(Q1, [
  async function touchReferences(fixture): Promise<void> {
    const target: string = path.join(fixture.root, 'target');
    await fs.writeFile(target, 'x');
    const old: number = new Date('2020-01-02T03:04:05Z').getTime();
    await setTimes(target, old);
    await followInRoot(fixture, target);
    await checkReferenceTouch(
      fixture,
      target,
      old,
    );
  },
]);
