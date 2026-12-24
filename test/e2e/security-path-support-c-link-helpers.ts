import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Before,
  expectSymlink,
  expectUid,
  expectUnchanged,
  type FixtureView,
  modeOf,
} from './security-path-support-fixtures.js';
import { chownCallsSince, chownMark } from './security-path-support-chown.js';
import { expectSingleChown, runWithBoundary } from './security-path-support-gating.js';
import { type GatedRun, runGated } from '../gated.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { chownTool } from '../../src/tools/chown.js';
import { expect } from 'vitest';

type AllowArgs = readonly [
  readonly [number, Before],
  readonly [string, Before],
];

const linkChownSetup = function linkChownSetup(uid: number): {
  readonly input: {
    noDereference: boolean;
    paths: string[];
    uid: number;
  };
  readonly mark: number;
} {
  return {
    input: { ...{ noDereference: true, paths: ['aliasdir/link'] }, ...{ uid } },
    mark: chownMark(),
  };
};
const assertLinkDenied = async (
  fixture: FixtureView,
  uid: number,
  link: string,
  linkBefore: Before,
): Promise<void> => {
  const { input, mark } = linkChownSetup(uid);
  await runWithBoundary(fixture, fixture.outside)(chownTool, input);
  await expectUnchanged(link, [linkBefore, ['uid', 'gid']]);
  expect(chownCallsSince(mark)).toEqual([]);
  await expectSymlink(link);
};

const assertLinkChmod = async (
  fixture: FixtureView,
): Promise<void> => {
  const targetMode: number = await modeOf(fixture.external);
  const input = {
    mode: '640',
    noDereference: true,
    paths: ['aliasdir/link'],
  };
  const pending: Promise<GatedRun> = runGated(
    chmodTool,
    input,
    fixture.sb,
  );
  const run: GatedRun = await pending;
  expect(run.error).toHaveProperty('code', 'unsupported');
  expect(await modeOf(fixture.external)).toBe(targetMode);
};

const assertLinkAllowed = async (
  fixture: FixtureView,
  [[uid, before], [link, linkBefore]]: AllowArgs,
): Promise<void> => {
  const { input, mark } = linkChownSetup(uid);
  const run: GatedRun = await runWithBoundary(fixture)(chownTool, input);
  expectSingleChown(run)(mark, [['lchown', link], [uid, linkBefore.gid]]);
  await expectSymlink(link);
  await expectUid(fixture.external, before.uid);
  await assertLinkChmod(fixture);
};

/** Checks chown and chmod through a parent symlink to a symlink link. */
export const expectNoDereferenceLinkChown = async (
  fixture: FixtureView,
  [uid, before]: readonly [number, Before],
): Promise<void> => {
  const link: string = path.join(fixture.outside, 'link');
  await fs.symlink(fixture.external, link);
  const linkBefore: Before = await fs.lstat(link);
  await assertLinkDenied(
    fixture,
    uid,
    link,
    linkBefore,
  );
  await assertLinkAllowed(fixture, [[uid, before], [link, linkBefore]]);
};
