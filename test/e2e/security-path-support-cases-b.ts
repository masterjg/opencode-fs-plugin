import * as fs from 'node:fs/promises';
import * as path from 'node:path';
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
import {
  expectUnchanged,
  type Fixture,
  linkAt,
  makeTraversalTree,
  type MutationCase,
} from './security-path-support-fixtures.js';
import {
  magic0,
  magic2,
  magic3,
} from '../magic-numbers.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import type { Stats } from 'node:fs';
import { truncateTool } from '../../src/tools/truncate.js';

/**
 * Checks recursive chown follows no external symlink targets.
 *
 * @param fixture - Test fixture.
 * @param uid - User id to chown to.
 */
const expectTraversalChown = async function expectTraversalChown(
  fixture: DeepReadonly<Fixture>,
  uid: number,
): Promise<void> {
  const before: Stats = await fs.lstat(fixture.external);
  const followMark: number = chownMark();
  const run: GatedRun = await runWithBoundary(
    chownTool,
    {
      paths: ['tree'],
      recursive: true,
      uid,
    },
    fixture,
  );
  expect((await fs.lstat(fixture.external)).uid).toBe(before.uid);
  noExternal(run);
  const followCalls: ChownCall[] = chownCallsSince(followMark);
  expect(followCalls.length).toBe(magic2);
  expect(followCalls.some((call: DeepReadonly<ChownCall>): boolean => call.path === fixture.external)).toBe(false);
};

/**
 * Checks a no-dereference recursive chown uses lchown on link entries.
 *
 * @param fixture - Test fixture.
 * @param tree - Root-local traversal tree.
 * @param uid - User id to chown to.
 * @param before - Original external target stats.
 */
const expectNoFollowTraversalChown = async function expectNoFollowTraversalChown(
  fixture: DeepReadonly<Fixture>,
  tree: string,
  uid: number,
  before: DeepReadonly<Stats>,
): Promise<void> {
  const noFollowMark: number = chownMark();
  await runWithBoundary(
    chownTool,
    {
      noDereference: true,
      paths: ['tree'],
      recursive: true,
      uid,
    },
    fixture,
  );
  expect((await fs.lstat(fixture.external)).uid).toBe(before.uid);
  expect((await fs.lstat(path.join(tree, 'external-link'))).isSymbolicLink()).toBe(true);
  const noFollowCalls: ChownCall[] = chownCallsSince(noFollowMark);
  expect(noFollowCalls.every((call: DeepReadonly<ChownCall>): boolean => call.op === 'lchown')).toBe(true);
  expect(noFollowCalls.map((call: DeepReadonly<ChownCall>): string => call.path)).toContain(
    path.join(tree, 'external-link'),
  );
  expect(noFollowCalls.some((call: DeepReadonly<ChownCall>): boolean => call.path === fixture.external)).toBe(false);
};

export const MUTATION_CASES_B: readonly MutationCase[] = [
  [
    'does not follow traversal symlinks in recursive chown',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const tree: string = await makeTraversalTree(fixture);
      const uid: number = process.getuid?.() ?? magic0;
      const before: Stats = await fs.lstat(fixture.external);
      await expectTraversalChown(fixture, uid);
      await expectNoFollowTraversalChown(
        fixture,
        tree,
        uid,
        before,
      );
    },
  ],
  [
    'gates truncate on the real external target',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      await linkAt(fixture, 'link');
      const before: Stats = await fs.stat(fixture.external);
      await runWithBoundary(
        truncateTool,
        { paths: ['link'], size: '0' },
        fixture,
        fixture.outside,
      );
      await expectUnchanged(
        fixture.external,
        before,
        ['size', 'mtimeMs'],
      );
      const run: GatedRun = await runWithBoundary(
        truncateTool,
        { paths: ['link'], size: '3' },
        fixture,
      );
      expect((await fs.stat(fixture.external)).size).toBe(magic3);
      expectResource(
        run,
        'fs_truncate',
        fixture.external,
      );
    },
  ],
  [
    'gates creation through a dangling external symlink',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const missing: string = path.join(fixture.outside, 'created.txt');
      await expectDanglingCreation({
        action: 'fs_truncate',
        allowed: { paths: ['dangling'], size: '2' },
        denied: { paths: ['dangling'], size: '2' },
        fixture,
        missing,
        spec: truncateTool,
      });
      expect((await fs.stat(missing)).size).toBe(magic2);
    },
  ],
];
