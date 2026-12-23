import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expectDanglingCreation,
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
  type MutationCase,
} from './security-path-support-fixtures.js';
import { type GatedRun, runGated } from '../gated.js';
import {
  magic1,
  magic8,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { expectReferenceTruncate } from './security-path-support-modes.js';
import type { Stats } from 'node:fs';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

export const MUTATION_CASES_E: readonly MutationCase[] = [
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
];
