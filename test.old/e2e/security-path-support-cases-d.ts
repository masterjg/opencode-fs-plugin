import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type ChownCall,
  chownCallsSince,
  chownMark,
} from './security-path-support-chown.js';
import {
  currentUid,
  decodeMutationCases,
  expectUnchanged,
  type FixtureView,
  linkTo,
  type MutationCase,
  type MutationRun,
} from './security-path-support-fixtures.js';
import { resourceList, runWithBoundary } from './security-path-support-gating.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import type { Stats } from 'node:fs';
import { ZERO } from '../../src/core/numbers.js';

const Q1: unknown = [
  { name: 'keeps external provenance through recursive chown', run: ZERO },
];

const assertDeniedOwnership = async function assertDeniedOwnership(
  fixture: FixtureView,
  uid: number,
): Promise<void> {
  const sub: string = path.join(fixture.tree, 'sub');
  const file: string = path.join(fixture.tree, 'sub/file');
  const states: readonly (readonly [string, Stats])[] = [
    [fixture.tree, await fs.lstat(fixture.tree)],
    [sub, await fs.lstat(sub)],
    [file, await fs.lstat(file)],
  ];
  const mark: number = chownMark();
  const input = { ...{ paths: ['alias'], recursive: true }, ...{ uid } };
  await runWithBoundary(fixture, fixture.tree)(chownTool, input);
  expect(chownCallsSince(mark)).toEqual([]);
  await eachSequential(states, async ([target, before]): Promise<void> => {
    await expectUnchanged(target, [before, ['uid', 'gid']]);
  });
};

const assertAllowedRecursive = async (
  fixture: FixtureView,
  details: readonly [number],
): Promise<void> => {
  const [uid] = details;
  const sub: string = path.join(fixture.tree, 'sub');
  const file: string = path.join(fixture.tree, 'sub/file');
  const mark: number = chownMark();
  const input = { ...{ paths: ['alias'], recursive: true }, ...{ uid } };
  const run: GatedRun = await runWithBoundary(fixture)(chownTool, input);
  const targets: readonly string[] = [
    fixture.tree,
    sub,
    file,
  ];
  const resources: string[] = resourceList(run, 'fs_chown');
  expect(resources).toEqual(expect.arrayContaining([...targets]));
  expect(resources.every((resource: string): boolean => resource.startsWith('/'))).toBe(true);
  const calls = chownCallsSince(mark);
  expect(calls.every((call: DeepReadonly<ChownCall>): boolean => call.op === 'chown')).toBe(true);
  const paths: readonly string[] = calls
    .map((call: DeepReadonly<ChownCall>): string => call.path)
    .sort();
  expect(paths).toEqual([...targets].sort());
};

const createRows = (): readonly MutationRun[] => [
  async (fixture: FixtureView): Promise<void> => {
    await linkTo(fixture, ['alias', fixture.tree]);
    const uid: number = currentUid();
    await assertDeniedOwnership(fixture, uid);
    await assertAllowedRecursive(fixture, [uid]);
  },
];

export const MUTATION_CASES_D: readonly MutationCase[] = decodeMutationCases(Q1, createRows());
