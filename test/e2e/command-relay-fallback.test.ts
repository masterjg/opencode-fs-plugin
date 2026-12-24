import {
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest';
import { type CageCall, state } from './command-relay-support-fallback-state.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { commandTool } from '../../src/tools/command.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { jsonRecordOf } from '../values.js';
import { loadProcageMock } from './command-mock-procage.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import type { Sandbox } from '../../src/core/sandbox.js';

vi.mock('procage', async (): Promise<Record<string, unknown>> => await loadProcageMock('fallback'));

beforeEach((): void => {
  state.calls.length = mv('magic0');
  state.docs.length = mv('magic0');
  state.proxyHosts.length = mv('magic0');
  state.spawns = mv('magic0');
  state.closed = mv('magic0');
});

/** Runs the command tool on a fresh sandbox with only node allowed. @returns The tool result. */
const launchFallback = async (): Promise<RunSpecResult<unknown>> => {
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-command-relay-fallback-');
  return await runSpec(commandTool, { args: ['-e', "process.stdout.write('ignored')"], command: 'node' }, sb, {
    allowCommands: ['node'],
  });
};

/** Asserts the fallback output body. @param result - Completed command run. */
const assertFallbackBody = (result: DeepReadonly<RunSpecResult<unknown>>): void => {
  const body: Record<string, unknown> = jsonRecordOf(result.result.stdout.toString(), 'fallback output');
  expect(body).toMatchObject({
    ...{ exitCode: mv('magic0'), network: false },
    ...{ networkMode: 'disabled', stdout: 'fallback' },
  });
  expect(body.networkReason).toMatch(/net-proxy/u);
};

/** Asserts the first cage call enabled the proxy decider. @param first - First cage call. */
const assertProxyOptions = (first: DeepReadonly<CageCall>): void => {
  expect(first.decide).toEqual(expect.any(Function));
  expect(first).toMatchObject({ decideLocal: true, decideTimeoutMs: mv('magic60000') });
  expect(state.proxyHosts).toEqual([[]]);
};

/** Asserts the second cage call dropped proxy options. */
const assertSecondCall = (): void => {
  const second: DeepReadonly<CageCall> | undefined = state.calls[mv('magic1')];
  if (second === NO_VALUE) {
    throw new Error('missing second cage call');
  }
  expect(second).not.toHaveProperty('decide');
  expect(second).not.toHaveProperty('decideLocal');
  expect(second).not.toHaveProperty('decideTimeoutMs');
};

/** Asserts both attempts lowered networking-off policies. */
const assertPolicies = (): void => {
  expect(state.docs).toHaveLength(mv('magic2'));
  for (const doc of state.docs) {
    expect(doc.net).toBe('none');
    expect(doc.ipc?.unix_sockets).toEqual([]);
  }
};

/** Asserts child cleanup and that no network request was recorded. @param result - Completed command run. */
const assertCleanup = (result: DeepReadonly<RunSpecResult<unknown>>): void => {
  expect(state.spawns).toBe(mv('magic1'));
  expect(state.closed).toBe(mv('magic1'));
  const granted: boolean = result.requests.some(
    (request: PermissionAssertInput): boolean => request.action === 'fs_command_network',
  );
  expect(granted).toBe(false);
};
it('retries with networking disabled when the egress proxy is unsupported', async (): Promise<void> => {
  const result: RunSpecResult<unknown> = await launchFallback();
  assertFallbackBody(result);
  expect(state.calls).toHaveLength(mv('magic2'));
  const first: DeepReadonly<CageCall> | undefined = state.calls[mv('magic0')];
  expect(first).toBeDefined();
  if (first !== NO_VALUE) {
    assertProxyOptions(first);
  }
  assertSecondCall();
  assertPolicies();
  assertCleanup(result);
});
