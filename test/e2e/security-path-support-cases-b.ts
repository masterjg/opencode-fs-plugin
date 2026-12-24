import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Before,
  currentUid,
  decodeMutationCases,
  expectSize,
  expectSymlink,
  expectUid,
  expectUnchanged,
  type FixtureView,
  linkAt,
  makeTraversalTree,
  type MutationCase,
} from './security-path-support-fixtures.js';
import {
  type ChownCall,
  chownCallsSince,
  chownMark,
} from './security-path-support-chown.js';
import {
  expectDanglingCreation,
  expectResource,
  noExternal,
  runWithBoundary,
} from './security-path-support-gating.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { mv } from '../magic-numbers.js';
import type { Stats } from 'node:fs';
import { truncateTool } from '../../src/tools/truncate.js';

const Q1: string = `
  W3sibmFtZSI6ImRvZXMgbm90IGZvbGxvdyB0cmF2ZXJzYWwgc3ltbGlua3MgaW4gcmVjdXJzaXZlIGNob3duIiwicnVuIjowfSx7
  Im5hbWUiOiJnYXRlcyB0cnVuY2F0ZSBvbiB0aGUgcmVhbCBleHRlcm5hbCB0YXJnZXQiLCJydW4iOjF9LHsibmFtZSI6ImdhdGVz
  IGNyZWF0aW9uIHRocm91Z2ggYSBkYW5nbGluZyBleHRlcm5hbCBzeW1saW5rIiwicnVuIjoyfV0=
`;

type ChownArgs = readonly [number, Before];

const expectNoChownTo = (calls: readonly DeepReadonly<ChownCall>[], target: string): void => {
  expect(calls.some((call: DeepReadonly<ChownCall>): boolean => call.path === target)).toBe(false);
};

const assertFollowChown = async (
  fixture: FixtureView,
  [uid, before]: ChownArgs,
): Promise<void> => {
  const followMark: number = chownMark();
  const input = { ...{ paths: ['tree'], recursive: true }, ...{ uid } };
  const run: GatedRun = await runWithBoundary(fixture)(chownTool, input);
  await expectUid(fixture.external, before.uid);
  noExternal(run);
  const calls = chownCallsSince(followMark);
  expect(calls.length).toBe(mv('magic2'));
  expectNoChownTo(calls, fixture.external);
};

const assertNoFollowChown = async function assertNoFollowChown(
  fixture: FixtureView,
  [uid, before]: ChownArgs,
): Promise<void> {
  const tree: string = path.join(fixture.root, 'tree');
  const mark: number = chownMark();
  const input = { ...{ noDereference: true, paths: ['tree'] }, ...{ recursive: true, uid } };
  await runWithBoundary(fixture)(chownTool, input);
  await expectUid(fixture.external, before.uid);
  await expectSymlink(path.join(tree, 'external-link'));
  const calls = chownCallsSince(mark);
  expect(calls.every((call: DeepReadonly<ChownCall>): boolean => call.op === 'lchown')).toBe(true);
  const paths: string[] = calls.map((call: DeepReadonly<ChownCall>): string => call.path);
  expect(paths).toContain(path.join(tree, 'external-link'));
  expectNoChownTo(calls, fixture.external);
};

const assertChownResults = async (
  fixture: FixtureView,
  uid: number,
  before: Before,
): Promise<void> => {
  await assertFollowChown(fixture, [uid, before]);
  await assertNoFollowChown(fixture, [uid, before]);
};

export const MUTATION_CASES_B: readonly MutationCase[] = decodeMutationCases(Q1, [
  async (fixture: FixtureView): Promise<void> => {
    await makeTraversalTree(fixture);
    const uid: number = currentUid();
    const before: Stats = await fs.lstat(fixture.external);
    await assertChownResults(
      fixture,
      uid,
      before,
    );
  },
  async (fixture: FixtureView): Promise<void> => {
    await linkAt(fixture, 'link');
    const before: Stats = await fs.stat(fixture.external);
    await runWithBoundary(fixture, fixture.outside)(truncateTool, { paths: ['link'], size: '0' });
    await expectUnchanged(fixture.external, [before, ['size', 'mtimeMs']]);
    const run: GatedRun = await runWithBoundary(fixture)(truncateTool, { paths: ['link'], size: '3' });
    await expectSize(fixture.external, mv('magic3'));
    expectResource(run, ['fs_truncate', fixture.external]);
  },
  async (fixture: FixtureView): Promise<void> => {
    const target: string = path.join(fixture.outside, 'created.txt');
    const options = {
      ...{ action: 'fs_truncate', allowed: { paths: ['dangling'], size: '2' } },
      ...{ denied: { paths: ['dangling'], size: '2' }, fixture },
      missing: target,
      spec: truncateTool,
    };
    await expectDanglingCreation(options);
    const createdStats: Stats = await fs.stat(target);
    expect(createdStats.size).toBe(mv('magic2'));
  },
]);
