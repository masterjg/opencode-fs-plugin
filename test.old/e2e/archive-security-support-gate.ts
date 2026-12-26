import { external, file } from './archive-security-support-assert.js';
import { type GatedRun, runGated } from '../gated.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { Fixture } from './archive-security-support-model.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import type { Sandbox } from '../../src/core/sandbox.js';

type SandboxArg = DeepReadonly<Sandbox>;
type Call = DeepReadonly<readonly [AnySpec, unknown]>;

const gate = (request: PermissionAssertInput): boolean => request.action === 'external_directory';

/** Runs a spec/input pair with a gate that denies external-directory access. */
export const deniedRun = async (sb: SandboxArg, [spec, input]: Call): Promise<GatedRun> => {
  const request: readonly [
    AnySpec,
    unknown,
    SandboxArg,
typeof gate,
  ] = [
    spec,
    input,
    sb,
    gate,
  ];
  return await runGated(...request);
};

/** Runs a spec/input pair and checks its success or error code. */
export const run = async function run(
  sb: SandboxArg,
  [spec, input]: Call,
  code?: string,
): Promise<GatedRun> {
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

/** Runs a spec/input pair that must fail with one expected code. */
export const refuseWith = async ({
  call,
  code,
  sb,
}: Readonly<{
  call: Call;
  code: string;
  sb: SandboxArg;
}>): Promise<GatedRun> => {
  const [specTool, input] = call;
  const args: readonly [
    AnySpec,
    unknown,
    SandboxArg,
  ] = [
    specTool,
    input,
    sb,
  ];
  const result: GatedRun = await runGated(...args);
  expect(result.error).toMatchObject({ code });
  return { ...result, requests: [...result.requests] };
};

/** Runs a spec/input pair that must be denied and leaves the fixture untouched. */
export const untouched = async (fixture: DeepReadonly<Fixture>, call: Call): Promise<GatedRun> => {
  const runResult: GatedRun = await deniedRun(fixture.sb, call);
  external(runResult, fixture.outside);
  await file(fixture.outsideFile, 'outside-original');
  return runResult;
};

/** Runs several pairs that must be denied and leave the fixture untouched. */
export const allUntouched = async (
  fixture: DeepReadonly<Fixture>,
  ...rest: readonly [calls: DeepReadonly<readonly Call[]>]
): Promise<void> => {
  const [calls] = rest;
  await calls.reduce(
    async (previous: unknown, call: Call): Promise<void> => {
      await previous;
      await untouched(fixture, call);
    },
    Promise.resolve(),
  );
};

type InterruptedInput = Readonly<{
  call: Call;
  sb: SandboxArg;
  signal: DeepReadonly<AbortSignal>;
}>;

/** Runs a spec/input pair that must fail as interrupted. */
export const interrupted = async (input: InterruptedInput): Promise<void> => {
  const {
    sb,
    call,
    signal,
  } = input;
  const [spec, raw] = call;
  const result: GatedRun = await runGated(
    spec,
    raw,
    sb,
    NO_VALUE,
    { signal },
  );
  expect(result.error).toMatchObject({ code: 'interrupted' });
};
