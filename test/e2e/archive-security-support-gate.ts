import { external, file } from './archive-security-support-assert.js';
import { type GatedRun, runGated } from '../gated.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { Fixture } from './archive-security-support-model.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/**
 * Runs a spec with a gate that denies external-directory access.
 *
 * @param spec - Tool spec.
 * @param input - Raw input.
 * @param sb - Sandbox.
 * @returns The gated run.
 */
export const deniedRun = async (
  spec: DeepReadonly<AnySpec>,
  input: unknown,
  sb: DeepReadonly<Sandbox>,
): Promise<GatedRun> =>
  await runGated(
    spec,
    input,
    sb,
    (request: PermissionAssertInput): boolean => request.action === 'external_directory',
  );

/**
 * Runs a spec that must be denied and leaves the fixture untouched.
 *
 * @param spec - Tool spec.
 * @param input - Raw input.
 * @param fixture - Test fixture.
 * @returns The gated run.
 */
export const untouched = async (
  spec: DeepReadonly<AnySpec>,
  input: unknown,
  fixture: DeepReadonly<Fixture>,
): Promise<GatedRun> => {
  const runResult: GatedRun = await deniedRun(
    spec,
    input,
    fixture.sb,
  );
  external(runResult, fixture.outside);
  await file(fixture.outsideFile, 'outside-original');
  return runResult;
};

/**
 * Runs several spec/input pairs that must be denied and leave the fixture untouched.
 *
 * @param pairs - Spec and input pairs.
 * @param fixture - Test fixture.
 * @returns Resolves after all runs.
 */
export const allUntouched = async (
  pairs: DeepReadonly<readonly (readonly [AnySpec, Record<string, unknown>])[]>,
  fixture: DeepReadonly<Fixture>,
): Promise<void> => {
  await eachSequential(pairs, async ([spec, input]): Promise<void> => {
    await untouched(
      spec,
      input,
      fixture,
    );
  });
};

/**
 * Runs a spec and checks its success or error code.
 *
 * @param spec - Tool spec.
 * @param input - Raw input.
 * @param sb - Sandbox.
 * @param code - Expected error code, when provided.
 * @returns The gated run.
 */
export const run = async (
  spec: DeepReadonly<AnySpec>,
  input: unknown,
  sb: DeepReadonly<Sandbox>,
  code?: string,
): Promise<GatedRun> => {
  const result: GatedRun = await runGated(
    spec,
    input,
    sb,
  );
  if (code === NO_VALUE) {
    expect(result.error).toBeUndefined();
  } else {
    expect(result.error).toMatchObject({ code });
  }
  return result;
};

/**
 * Runs a spec that must fail as interrupted.
 *
 * @param spec - Tool spec.
 * @param input - Raw input.
 * @param sb - Sandbox.
 * @param signal - Aborted signal.
 * @returns Resolves after checking.
 */
export const interrupted = async (
  spec: DeepReadonly<AnySpec>,
  input: unknown,
  sb: DeepReadonly<Sandbox>,
  signal: DeepReadonly<AbortSignal>,
): Promise<void> => {
  expect((await runGated(
    spec,
    input,
    sb,
    NO_VALUE,
    { signal },
  )).error).toMatchObject({ code: 'interrupted' });
};
