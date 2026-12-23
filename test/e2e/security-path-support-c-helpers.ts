import {
  expectResource,
  runChownBoundary,
} from './security-path-support-gating.js';
import {
  type Fixture,
  modeOf,
} from './security-path-support-fixtures.js';
import { chmodTool } from '../../src/tools/chmod.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expectChownCall } from './security-path-support-chown.js';
import { expectModeChange } from './security-path-support-modes.js';
import type { GatedRun } from '../gated.js';
import { magic0o600 } from '../magic-numbers.js';
import type { Stats } from 'node:fs';

type FixtureView = DeepReadonly<Fixture>;
type Task = Promise<void>;
type Before = DeepReadonly<Stats>;

/**
 * Runs a denied and allowed chmod through one boundary, checking the mode.
 *
 * @param fixture - Test fixture.
 * @param target - Mutated path.
 * @param boundary - Boundary path.
 * @param input - Tool input for both runs.
 * @param after - Expected mode after the allowed run.
 * @returns The allowed run.
 */
export const runModeChange = async function runModeChange(
  fixture: FixtureView,
  target: string,
  boundary: string,
  input: unknown,
  after: number,
): Promise<GatedRun> {
  const before: number = await modeOf(target);
  const options = {
    after,
    allowed: input,
    before,
    boundary,
    denied: input,
    fixture,
    spec: chmodTool,
    target,
  };
  return await expectModeChange(options);
};

/**
 * Checks a no-dereference chmod through a parent symlink to the target.
 *
 * @param fixture - Test fixture.
 */
const expectNoDerefChmod = async function expectNoDerefChmod(fixture: FixtureView): Promise<void> {
  const chmodAllowed: GatedRun = await runModeChange(
    fixture,
    fixture.external,
    fixture.outside,
    {
      mode: '600',
      noDereference: true,
      paths: ['aliasdir/target.txt'],
    },
    magic0o600,
  );
  expectResource(
    chmodAllowed,
    'fs_chmod',
    fixture.external,
  );
};

/**
 * Checks a no-dereference chown through a parent symlink to the target.
 *
 * @param fixture - Test fixture.
 * @param uid - User id to chown to.
 * @param before - Original external target stats.
 */
const expectNoDerefChown = async function expectNoDerefChown(
  fixture: FixtureView,
  uid: number,
  before: Before,
): Promise<void> {
  const { allowedMark, run } = await runChownBoundary(fixture, before, {
    noDereference: true,
    paths: ['aliasdir/target.txt'],
    uid,
  });
  expectResource(
    run,
    'fs_chown',
    fixture.external,
  );
  expectChownCall(
    allowedMark,
    'lchown',
    fixture.external,
    uid,
    before.gid,
  );
};

/** Checks chmod and chown through a parent symlink to the external target. */
export const expectNoDereferenceTargetChown = async function expectNoDereferenceTargetChown(
  fixture: FixtureView,
  uid: number,
  before: Before,
): Task {
  await expectNoDerefChmod(fixture);
  await expectNoDerefChown(
    fixture,
    uid,
    before,
  );
};
