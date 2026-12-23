import * as fs from 'node:fs/promises';
import { chownCallsSince, chownMark } from './security-path-support-chown.js';
import {
  expectUnchanged,
  type Fixture,
  linkAt,
  modeOf,
} from './security-path-support-fixtures.js';
import { type GatedRun, runGated } from '../gated.js';
import type { AnySpec } from '../cases.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { pathExists } from '../helpers.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { requested } from './archive-security-support-assert.js';
import type { Stats } from 'node:fs';
import type { ToolSpec } from '../../src/core/types.js';
import { truncateTool } from '../../src/tools/truncate.js';

interface DanglingOptions {
  action: string;
  allowed: unknown;
  denied: unknown;
  fixture: Fixture;
  missing: string;
  spec: AnySpec;
}

interface ReferenceTruncateOptions {
  after: number;
  before: DeepReadonly<Stats>;
  fixture: Fixture;
  local: string;
}

interface ModeChangeOptions {
  after: number;
  allowed: unknown;
  before: number;
  boundary: string;
  denied: unknown;
  fixture: Fixture;
  spec: AnySpec;
  target: string;
}

type RunView = DeepReadonly<GatedRun>;
type RequestView = DeepReadonly<PermissionAssertInput>;
type TargetView = DeepReadonly<Pick<ModeChangeOptions, 'boundary'>>;
type ModeOptions = DeepReadonly<ModeChangeOptions>;
type DanglingView = DeepReadonly<DanglingOptions>;
type ReferenceView = DeepReadonly<ReferenceTruncateOptions>;
type Outcome = Promise<GatedRun>;

/** Denies external directory access. */
const denyExternal = ({ action }: RequestView): boolean => action === 'external_directory';

/** Asserts that the run failed on an external directory denial. */
const expectDenied = (run: RunView, options: TargetView): void => {
  expect(run.error).toBeInstanceOf(Error);
  expect(errorOf(run.error).message).toBe('permission denied by test');
  expect(run.requests).toEqual([
    expect.objectContaining({
      action: 'external_directory',
      resources: [`${options.boundary}/*`],
    }),
  ]);
};

/** Lists the requested resources for one action. */
export const resourceList = requested;

/** Asserts that one action requested a resource. */
export const expectResource = (run: RunView, action: string, target: string): void => {
  expect(resourceList(run, action)).toContain(target);
};

/** Asserts that one action requested exactly the given resources. */
export const expectResources = (run: RunView, action: string, targets: readonly string[]): void => {
  expect(resourceList(run, action)).toEqual(expect.arrayContaining([...targets]));
};

/** Asserts that no external directory permission was requested. */
export const noExternal = (run: RunView): void => {
  expect(run.requests.some((request: RequestView): boolean => request.action === 'external_directory')).toBe(false);
};

/** Runs a tool, denying external access when a boundary is given. */
export const runWithBoundary = async <I>(
  spec: DeepReadonly<ToolSpec<I>>,
  raw: unknown,
  fixture: DeepReadonly<Fixture>,
  boundary?: string,
): Outcome => {
  const run: GatedRun = await runGated(
    spec,
    raw,
    fixture.sb,
    boundary === NO_VALUE ? NO_VALUE : denyExternal,
  );
  if (boundary === NO_VALUE) {
    expect(run.error).toBeUndefined();
  } else {
    expectDenied(run, { boundary });
  }
  return run;
};

/** Exercises a denied and an allowed chmod, checking the mode around both. */
export const expectModeChange = async ({
  after,
  allowed,
  before,
  boundary,
  denied,
  fixture,
  spec,
  target,
}: ModeOptions): Outcome => {
  await runWithBoundary(
    spec,
    denied,
    fixture,
    boundary,
  );
  expect(await modeOf(target)).toBe(before);
  const run: GatedRun = await runWithBoundary(
    spec,
    allowed,
    fixture,
  );
  expect(await modeOf(target)).toBe(after);
  return run;
};

/** Exercises denial and creation through a dangling external symlink. */
export const expectDanglingCreation = async function expectDanglingCreation({
  action,
  allowed,
  denied,
  fixture,
  missing,
  spec,
}: DanglingView): Outcome {
  await linkAt(
    fixture,
    'dangling',
    missing,
  );
  await runWithBoundary(
    spec,
    denied,
    fixture,
    fixture.outside,
  );
  expect(await pathExists(missing)).toBe(false);
  const run: GatedRun = await runWithBoundary(
    spec,
    allowed,
    fixture,
  );
  expect(await pathExists(missing)).toBe(true);
  expectResource(
    run,
    action,
    missing,
  );
  return run;
};

/** Outcomes of a denied and an allowed chown through a boundary. */
export interface ChownBoundaryOutcome {
  readonly allowedMark: number;
  readonly run: GatedRun;
}

/** Runs a denied and an allowed chown, checking calls and target ownership. */
export const runChownBoundary = async function runChownBoundary(
  fixture: DeepReadonly<Fixture>,
  before: DeepReadonly<Stats>,
  input: unknown,
): Promise<ChownBoundaryOutcome> {
  const deniedMark: number = chownMark();
  await runWithBoundary(
    chownTool,
    input,
    fixture,
    fixture.outside,
  );
  expect(chownCallsSince(deniedMark)).toEqual([]);
  await expectUnchanged(
    fixture.external,
    before,
    ['uid', 'gid'],
  );
  const allowedMark: number = chownMark();
  const run: GatedRun = await runWithBoundary(
    chownTool,
    input,
    fixture,
  );
  return { allowedMark, run };
};

/** Exercises a denied and an allowed truncate through an external reference. */
export const expectReferenceTruncate = async ({
  after,
  before,
  fixture,
  local,
}: ReferenceView): Outcome => {
  await runWithBoundary(
    truncateTool,
    { paths: ['local'], reference: 'reference' },
    fixture,
    fixture.outside,
  );
  await expectUnchanged(
    local,
    before,
    ['size', 'mtimeMs'],
  );
  const run: GatedRun = await runWithBoundary(
    truncateTool,
    { paths: ['local'], reference: 'reference' },
    fixture,
  );
  expect((await fs.stat(local)).size).toBe(after);
  return run;
};
