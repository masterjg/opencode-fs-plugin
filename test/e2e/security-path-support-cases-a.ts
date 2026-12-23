import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expectResource,
  expectResources,
  noExternal,
  runChownBoundary,
  runWithBoundary,
} from './security-path-support-gating.js';
import {
  type Fixture,
  linkAt,
  makeTraversalTree,
  modeOf,
  type MutationCase,
} from './security-path-support-fixtures.js';
import {
  magic0,
  magic0o600,
  magic0o640,
  magic0o700,
  magic0o755,
  magic1,
} from '../magic-numbers.js';
import { chmodTool } from '../../src/tools/chmod.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { expectChownCall } from './security-path-support-chown.js';
import { expectModeChange } from './security-path-support-modes.js';
import type { GatedRun } from '../gated.js';
import type { Stats } from 'node:fs';

export const MUTATION_CASES_A: readonly MutationCase[] = [
  [
    'gates chmod on the real external target',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      await linkAt(fixture, 'link');
      const run: GatedRun = await expectModeChange({
        after: magic0o600,
        allowed: { mode: '600', paths: ['link'] },
        before: await modeOf(fixture.external),
        boundary: fixture.outside,
        denied: { mode: '600', paths: ['link'] },
        fixture,
        spec: chmodTool,
        target: fixture.external,
      });
      expectResource(
        run,
        'fs_chmod',
        fixture.external,
      );
      expect((await fs.lstat(path.join(fixture.root, 'link'))).isSymbolicLink()).toBe(true);
    },
  ],
  [
    'follows an in-root chmod symlink without an external gate',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const target: string = path.join(fixture.root, 'target');
      await fs.writeFile(target, 'x');
      await fs.chmod(target, magic0o640);
      await linkAt(
        fixture,
        'in-link',
        target,
      );
      const run: GatedRun = await runWithBoundary(
        chmodTool,
        { mode: '600', paths: ['in-link'] },
        fixture,
      );
      expect(await modeOf(target)).toBe(magic0o600);
      noExternal(run);
      expectResource(
        run,
        'fs_chmod',
        'target',
      );
    },
  ],
  [
    'never follows traversal symlinks in recursive chmod',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const tree: string = await makeTraversalTree(fixture);
      const run: GatedRun = await runWithBoundary(
        chmodTool,
        {
          mode: '700',
          paths: ['tree'],
          recursive: true,
        },
        fixture,
      );
      expect(await modeOf(tree)).toBe(magic0o700);
      expect(await modeOf(path.join(tree, 'file'))).toBe(magic0o700);
      expect(await modeOf(fixture.external)).toBe(magic0o640);
      noExternal(run);
      await fs.unlink(path.join(tree, 'external-link'));
      const noFollowInput = {
        mode: '755',
        noDereference: true,
        paths: ['tree'],
        recursive: true,
      };
      await runWithBoundary(
        chmodTool,
        noFollowInput,
        fixture,
      );
      expect(await modeOf(path.join(tree, 'file'))).toBe(magic0o755);
    },
  ],
  [
    'gates chmod references before reading them',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      await fs.chmod(fixture.external, magic0o600);
      const local: string = path.join(fixture.root, 'local');
      await fs.writeFile(local, 'x');
      await fs.chmod(local, magic0o640);
      await linkAt(fixture, 'reference');
      const run: GatedRun = await expectModeChange({
        after: magic0o600,
        allowed: { paths: ['local'], reference: 'reference' },
        before: await modeOf(local),
        boundary: fixture.outside,
        denied: { paths: ['local'], reference: 'reference' },
        fixture,
        spec: chmodTool,
        target: local,
      });
      expectResources(
        run,
        'fs_chmod',
        [fixture.external, 'local'],
      );
    },
  ],
  [
    'gates chown on the real external target',
    async (fixture: DeepReadonly<Fixture>): Promise<void> => {
      const uid: number = process.getuid?.() ?? magic0;
      const before: Stats = await fs.lstat(fixture.external);
      await linkAt(fixture, 'link');
      const { allowedMark, run } = await runChownBoundary(
        fixture,
        before,
        { paths: ['link'], uid },
      );
      expect(run.result?.metadata).toMatchObject({ changed: magic1 });
      expectResource(
        run,
        'fs_chown',
        fixture.external,
      );
      expectChownCall(
        allowedMark,
        'chown',
        fixture.external,
        uid,
        before.gid,
      );
      expect((await fs.lstat(fixture.external)).uid).toBe(uid);
    },
  ],
];
