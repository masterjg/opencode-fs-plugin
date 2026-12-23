import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  chownCallsSince,
  chownMark,
} from './security-path-support-chown.js';
import {
  expectDirectoryModes,
  expectTreeReferenceBoundaries,
  expectTreeTouchBoundaries,
} from './security-path-support-c-tree-helpers.js';
import {
  expectUnchanged,
  type Fixture,
  linkAt,
  type MutationCase,
} from './security-path-support-fixtures.js';
import { type GatedRun, runGated } from '../gated.js';
import {
  magic0,
  magic0o640,
} from '../magic-numbers.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { expectNoDereferenceLinkChown } from './security-path-support-c-link-helpers.js';
import { expectNoDereferenceTargetChown } from './security-path-support-c-helpers.js';
import { runWithBoundary } from './security-path-support-gating.js';
import type { Stats } from 'node:fs';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

type FixtureView = DeepReadonly<Fixture>;
type Before = DeepReadonly<Stats>;
type Task = Promise<void>;

/**
 * Confirms a denied no-dereference touch leaves the target unchanged.
 *
 * @param fixture - Test fixture.
 * @param before - Original external target stats.
 */
const expectNoDerefTouchDenied = async function expectNoDerefTouchDenied(
  fixture: FixtureView,
  before: Before,
): Promise<void> {
  const denied: GatedRun = await runWithBoundary(
    touchTool,
    { noDereference: true, paths: ['aliasdir/target.txt'] },
    fixture,
    fixture.outside,
  );
  expect(denied.requests[magic0]?.resources).toEqual([`${fixture.outside}/*`]);
  await expectUnchanged(
    fixture.external,
    before,
    ['atimeMs', 'mtimeMs'],
  );
};

/**
 * Confirms a denied no-dereference truncate leaves the target unchanged.
 *
 * @param fixture - Test fixture.
 * @param before - Original external target stats.
 */
const expectNoDerefTruncateDenied = async function expectNoDerefTruncateDenied(
  fixture: FixtureView,
  before: Before,
): Promise<void> {
  const denied: GatedRun = await runWithBoundary(
    truncateTool,
    {
      noDereference: true,
      paths: ['aliasdir/target.txt'],
      size: '0',
    },
    fixture,
    fixture.outside,
  );
  expect(denied.requests[magic0]?.resources).toEqual([`${fixture.outside}/*`]);
  await expectUnchanged(
    fixture.external,
    before,
    [
      'size',
      'mode',
      'mtimeMs',
    ],
  );
};

export const MUTATION_CASES_C: readonly MutationCase[] = [
  [
    'resolves parent symlinks for noDereference mutations',
    async (fixture: FixtureView): Task => {
      const uid: number = process.getuid?.() ?? magic0;
      const before: Stats = await fs.lstat(fixture.external);
      await linkAt(
        fixture,
        'aliasdir',
        fixture.outside,
      );
      await expectNoDereferenceTargetChown(
        fixture,
        uid,
        before,
      );
      await expectNoDereferenceLinkChown(
        fixture,
        uid,
        before,
      );
    },
  ],
  [
    'gates noDereference touch and truncate through a parent symlink',
    async (fixture: FixtureView): Task => {
      const touchBefore: Stats = await fs.lstat(fixture.external);
      await linkAt(
        fixture,
        'aliasdir',
        fixture.outside,
      );
      await expectNoDerefTouchDenied(fixture, touchBefore);
      const truncateBefore: Stats = await fs.lstat(fixture.external);
      await expectNoDerefTruncateDenied(fixture, truncateBefore);
      expect(await fs.readFile(fixture.external, 'utf8')).toBe('external');
    },
  ],
  [
    'refuses chown on the sandbox root before permission or mutation',
    async (fixture: FixtureView): Task => {
      const uid: number = process.getuid?.() ?? magic0;
      const before: Stats = await fs.lstat(fixture.root);
      const mark: number = chownMark();
      const run: GatedRun = await runGated(
        chownTool,
        { paths: ['.'], uid },
        fixture.sb,
      );
      expect(run.error).toMatchObject({ code: 'outside' });
      expect(run.requests).toHaveLength(magic0);
      expect(chownCallsSince(mark)).toEqual([]);
      expect((await fs.lstat(fixture.root)).uid).toBe(before.uid);
    },
  ],
  [
    'uses directory targets and conservative reference boundaries',
    async (fixture: FixtureView): Task => {
      const local: string = path.join(fixture.root, 'local');
      await fs.writeFile(local, '1234');
      await fs.chmod(local, magic0o640);
      await expectDirectoryModes(fixture, local);
      await expectTreeReferenceBoundaries(fixture, local);
      await expectTreeTouchBoundaries({ fixture, local });
    },
  ],
];
