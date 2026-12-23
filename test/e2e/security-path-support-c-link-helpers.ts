import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  chownCallsSince,
  chownMark,
  expectChownCall,
} from './security-path-support-chown.js';
import {
  expectResource,
  runWithBoundary,
} from './security-path-support-gating.js';
import {
  expectUnchanged,
  type Fixture,
  modeOf,
} from './security-path-support-fixtures.js';
import { type GatedRun, runGated } from '../gated.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { Stats } from 'node:fs';

type FixtureView = DeepReadonly<Fixture>;
type Task = Promise<void>;
type Before = DeepReadonly<Stats>;

/**
 * Checks a denied no-dereference chown of a parent symlink.
 *
 * @param fixture - Test fixture.
 * @param uid - User id to chown to.
 * @param link - Link path inside the outside tree.
 * @param linkBefore - Original link stats.
 */
const expectNoDerefLinkDenied = async function expectNoDerefLinkDenied(
  fixture: FixtureView,
  uid: number,
  link: string,
  linkBefore: Before,
): Promise<void> {
  const linkDeniedMark: number = chownMark();
  await runWithBoundary(
    chownTool,
    {
      noDereference: true,
      paths: ['aliasdir/link'],
      uid,
    },
    fixture,
    fixture.outside,
  );
  await expectUnchanged(
    link,
    linkBefore,
    ['uid', 'gid'],
  );
  expect(chownCallsSince(linkDeniedMark)).toEqual([]);
  expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
};

/**
 * Asserts a requested link chown resource and lchown call.
 *
 * @param run - Allowed run.
 * @param mark - Chown mark captured before the run.
 * @param link - Link path.
 * @param uid - User id to chown to.
 * @param gid - Expected group id.
 */
const expectLinkChown = function expectLinkChown(
  run: DeepReadonly<GatedRun>,
  mark: number,
  link: string,
  uid: number,
  gid: number,
): void {
  expectResource(
    run,
    'fs_chown',
    link,
  );
  expectChownCall(
    mark,
    'lchown',
    link,
    uid,
    gid,
  );
};

/**
 * Checks an allowed no-dereference chown of a parent symlink.
 *
 * @param fixture - Test fixture.
 * @param uid - User id to chown to.
 * @param before - Original external target stats.
 * @param link - Link path inside the outside tree.
 * @param linkBefore - Original link stats.
 */
const expectNoDerefLinkAllowed = async function expectNoDerefLinkAllowed(
  fixture: FixtureView,
  uid: number,
  before: Before,
  link: string,
  linkBefore: Before,
): Promise<void> {
  const linkAllowedMark: number = chownMark();
  const linkAllowed: GatedRun = await runWithBoundary(
    chownTool,
    {
      noDereference: true,
      paths: ['aliasdir/link'],
      uid,
    },
    fixture,
  );
  expectLinkChown(
    linkAllowed,
    linkAllowedMark,
    link,
    uid,
    linkBefore.gid,
  );
  expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
  expect((await fs.lstat(fixture.external)).uid).toBe(before.uid);
};

/**
 * Checks no-dereference chmod on a parent symlink is unsupported.
 *
 * @param fixture - Test fixture.
 */
const expectNoDerefLinkChmod = async function expectNoDerefLinkChmod(fixture: FixtureView): Promise<void> {
  const targetMode: number = await modeOf(fixture.external);
  const linkChmod: GatedRun = await runGated(
    chmodTool,
    {
      mode: '640',
      noDereference: true,
      paths: ['aliasdir/link'],
    },
    fixture.sb,
  );
  expect(linkChmod.error).toMatchObject({ code: 'unsupported' });
  expect(await modeOf(fixture.external)).toBe(targetMode);
};

/** Checks chown and chmod through a parent symlink to a symlink link. */
export const expectNoDereferenceLinkChown = async function expectNoDereferenceLinkChown(
  fixture: FixtureView,
  uid: number,
  before: Before,
): Task {
  const link: string = path.join(fixture.outside, 'link');
  await fs.symlink(fixture.external, link);
  const linkBefore: Stats = await fs.lstat(link);
  await expectNoDerefLinkDenied(
    fixture,
    uid,
    link,
    linkBefore,
  );
  await expectNoDerefLinkAllowed(
    fixture,
    uid,
    before,
    link,
    linkBefore,
  );
  await expectNoDerefLinkChmod(fixture);
};
