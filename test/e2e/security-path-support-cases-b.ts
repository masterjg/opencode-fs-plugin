import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type ChownCall,
  chownCallsSince,
  chownMark,
} from './security-path-support-chown.js';
import {
  expectDanglingCreation,
  expectReferenceTruncate,
  expectResource,
  expectResources,
  noExternal,
  runWithBoundary,
} from './security-path-support-gating.js';
import {
  expectUnchanged,
  type Fixture,
  isoMtime,
  linkAt,
  makeTraversalTree,
  type MutationCase,
} from './security-path-support-fixtures.js';
import { type GatedRun, runGated } from '../gated.js';
import {
  magic0,
  magic1,
  magic2,
  magic3,
  magic8,
} from '../magic-numbers.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { Stats } from 'node:fs';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

export const MUTATION_CASES_B: readonly MutationCase[] = [
  [
    'does not follow traversal symlinks in recursive chown',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const tree: string = await makeTraversalTree(fixture);
      const uid: number = process.getuid?.() ?? magic0;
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
      expect(noFollowCalls.some((call: DeepReadonly<ChownCall>): boolean => call.path === fixture.external)).toBe(
        false,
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
  [
    'resolves in-root dangling symlinks and rejects link cycles',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const target: string = path.join(fixture.root, 'created');
      await linkAt(
        fixture,
        'dangling',
        target,
      );
      const created: GatedRun = await runWithBoundary(
        truncateTool,
        { paths: ['dangling'], size: '1' },
        fixture,
      );
      expect((await fs.stat(target)).size).toBe(magic1);
      noExternal(created);
      await fs.symlink('cycle2', path.join(fixture.root, 'cycle1'));
      await fs.symlink('cycle1', path.join(fixture.root, 'cycle2'));
      const cycle: GatedRun = await runGated(
        truncateTool,
        { paths: ['cycle1'], size: '1' },
        fixture.sb,
      );
      expect(cycle.error).toMatchObject({ code: 'io' });
    },
  ],
  [
    'gates truncate references before reading their size',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const local: string = path.join(fixture.root, 'local');
      await fs.writeFile(local, '1234');
      await linkAt(fixture, 'reference');
      const before: Stats = await fs.lstat(local);
      const run: GatedRun = await expectReferenceTruncate({
        after: magic8,
        before,
        fixture,
        local,
      });
      expectResources(
        run,
        'fs_truncate',
        [fixture.external, 'local'],
      );
    },
  ],
  [
    'gates touch on the real external target',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      await linkAt(fixture, 'link');
      const before: Stats = await fs.lstat(fixture.external);
      await runWithBoundary(
        touchTool,
        { paths: ['link'] },
        fixture,
        fixture.outside,
      );
      await expectUnchanged(
        fixture.external,
        before,
        ['atimeMs', 'mtimeMs'],
      );
      const run: GatedRun = await runWithBoundary(
        touchTool,
        { date: '@1000000000', paths: ['link'] },
        fixture,
      );
      expect(await isoMtime(fixture.external)).toBe('2001-09-09T01:46:40.000Z');
      expectResource(
        run,
        'fs_touch',
        fixture.external,
      );
    },
  ],
  [
    'gates touch creation through a dangling external symlink',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      await expectDanglingCreation({
        action: 'fs_touch',
        allowed: { paths: ['dangling'] },
        denied: { paths: ['dangling'] },
        fixture,
        missing: path.join(fixture.outside, 'touched.txt'),
        spec: touchTool,
      });
    },
  ],
  [
    'follows an in-root touch symlink and gates touch references',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const target: string = path.join(fixture.root, 'target');
      await fs.writeFile(target, 'x');
      const old: Date = new Date('2020-01-02T03:04:05Z');
      await fs.utimes(
        target,
        old,
        old,
      );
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
      await fs.utimes(
        target,
        old,
        old,
      );
      const referenceTime: Date = new Date('2019-05-06T07:08:09Z');
      await fs.utimes(
        fixture.external,
        referenceTime,
        referenceTime,
      );
      await linkAt(fixture, 'reference');
      await runWithBoundary(
        touchTool,
        { paths: ['target'], reference: 'reference' },
        fixture,
        fixture.outside,
      );
      expect(await isoMtime(target)).toBe(old.toISOString());
      await runWithBoundary(
        touchTool,
        { paths: ['target'], reference: 'reference' },
        fixture,
      );
      expect(await isoMtime(target)).toBe(referenceTime.toISOString());
    },
  ],
];
