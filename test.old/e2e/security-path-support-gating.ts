import {
  chownCallsSince,
  chownMark,
  expectChownCall,
} from './security-path-support-chown.js';
import {
  expectUnchanged,
  type FixtureView,
  linkTo,
} from './security-path-support-fixtures.js';
import { type GatedRun, runGated } from '../gated.js';
import type { AnySpec } from '../cases.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { pathExists } from '../helpers.js';
import { requested } from './archive-security-support-assert.js';
import type { Stats } from 'node:fs';

interface DanglingOptions {
  action: string;
  allowed: unknown;
  denied: unknown;
  fixture: FixtureView;
  missing: string;
  spec: AnySpec;
}

type RunView = DeepReadonly<GatedRun>;
type RequestView = DeepReadonly<GatedRun['requests'][number]>;
type DanglingView = DeepReadonly<DanglingOptions>;

/** Denies external directory access. */
const denyExternal = ({ action }: RequestView): boolean => action === 'external_directory';

/** Lists the requested resources for one action. */
export const resourceList = requested;

/** Asserts that one action requested a resource. */
export const expectResource = function expectResource(
  run: RunView,
  actionAndTarget: readonly [string, string],
): void {
  const [action, target] = actionAndTarget;
  expect(resourceList(run, action)).toContain(target);
};

type ChownDetails = readonly [readonly ['chown' | 'lchown', string], readonly [number, number]];

/** Asserts one chown call and its requested resource. */
export const expectSingleChown = (
  run: RunView,
): (mark: number, details: ChownDetails) => void => (mark, details): void => {
  const [[op, target], [uid, gid]] = details;
  expectResource(run, ['fs_chown', target]);
  expectChownCall(mark, [[op, target], [uid, gid]]);
};

/** Asserts that one action requested exactly the given resources. */
export const expectResources = (
  run: RunView,
  action: string,
  targets: readonly string[],
): void => {
  expect(resourceList(run, action)).toEqual(expect.arrayContaining([...targets]));
};

/** Asserts that no external directory permission was requested. */
export const noExternal = function noExternal(run: RunView): void {
  const hits: readonly RequestView[] = run.requests.filter(
    (request: RequestView): boolean => request.action === 'external_directory',
  );
  expect(hits).toEqual([]);
};

/** Checks a boundary outcome against its expected denial state. */
const assertBoundary = function assertBoundary(run: RunView, boundary: string | undefined): void {
  if (typeof boundary === 'undefined') {
    expect(run.error).toBeUndefined();
    return;
  }
  expect(run.error).toBeInstanceOf(Error);
  expect(errorOf(run.error).message).toBe('permission denied by test');
  expect(run.requests).toEqual([
    expect.objectContaining({
      action: 'external_directory',
      resources: [`${boundary}/*`],
    }),
  ]);
};

/** Builds a sandbox runner, denying external access when a boundary is given. */
export type FixtureRun = (spec: AnySpec, raw: unknown) => Promise<GatedRun>;

export const runWithBoundary = function runWithBoundary(
  fixture: FixtureView,
  boundary?: string,
): FixtureRun {
  return async function runFixtureTool(spec: AnySpec, raw: unknown): Promise<GatedRun> {
    const deny = typeof boundary === 'undefined' ? NO_VALUE : denyExternal;
    const run: GatedRun = await runGated(
      spec,
      raw,
      fixture.sb,
      deny,
    );
    assertBoundary(run, boundary);
    return run;
  };
};

const denyDangling = async function denyDangling(
  options: DanglingView,
): Promise<void> {
  const fixture: FixtureView = options.fixture;
  const spec: AnySpec = options.spec;
  const denied: unknown = options.denied;
  const missing: string = options.missing;
  await linkTo(fixture, ['dangling', missing]);
  await runWithBoundary(fixture, fixture.outside)(spec, denied);
  const present: boolean = await pathExists(missing);
  expect(present).toBe(false);
};

/** Exercises denial and creation through a dangling external symlink. */
export const expectDanglingCreation: (
  options: DanglingView,
) => Promise<GatedRun> = async (
  options,
): Promise<GatedRun> => {
  const action: string = options.action;
  const allowed: unknown = options.allowed;
  const fixture: FixtureView = options.fixture;
  const missing: string = options.missing;
  const spec: AnySpec = options.spec;
  await denyDangling(options);
  const run: GatedRun = await runWithBoundary(fixture)(spec, allowed);
  const present: boolean = await pathExists(missing);
  expect(present).toBe(true);
  expectResource(run, [action, missing]);
  return run;
};

/** Outcomes of a denied and an allowed chown through a boundary. */
export interface ChownBoundaryOutcome {
  readonly allowedMark: number;
  readonly run: GatedRun;
}

/** Runs a denied and an allowed chown, checking calls and target ownership. */
export const runChownBoundary = async function runChownBoundary(
  fixture: FixtureView,
  beforeAndInput: readonly [DeepReadonly<Stats>, unknown],
): Promise<ChownBoundaryOutcome> {
  const [before, input] = beforeAndInput;
  const deniedMark: number = chownMark();
  await runWithBoundary(fixture, fixture.outside)(chownTool, input);
  expect(chownCallsSince(deniedMark)).toEqual([]);
  await expectUnchanged(fixture.external, [before, ['uid', 'gid']]);
  const allowedMark: number = chownMark();
  const run: GatedRun = await runWithBoundary(fixture)(chownTool, input);
  return { allowedMark, run };
};
