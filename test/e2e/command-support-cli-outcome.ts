import type * as Procage from 'procage';
import {
  magic0,
  magic1,
  magic4,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { ExecOutcome } from '../../src/tools/command.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { PermissionGate } from '../../src/core/permissions.js';
import type { RunContext } from '../../src/core/types.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** An empty result buffer shared by the fixture builders. */
const EMPTY: Buffer = Buffer.alloc(magic0);

/**
 * Builds an exec outcome with defaults.
 *
 * @param overrides - Fields to replace.
 * @returns The outcome fixture.
 */
export const outcome = (overrides: DeepReadonly<Partial<ExecOutcome>> = {}): ExecOutcome => {
  const base: ExecOutcome = {
    aborted: false,
    exitCode: magic0,
    networkMode: 'disabled',
    signal: null,
    stderr: EMPTY,
    stdout: EMPTY,
    timedOut: false,
    violations: [],
  };
  const violations: ExecOutcome['violations']
    = overrides.violations === NO_VALUE
      ? base.violations
      : overrides.violations.map(
        (entry: DeepReadonly<ExecOutcome['violations'][number]>): ExecOutcome['violations'][number] => ({ ...entry }),
      );
  return {
    ...base,
    ...overrides,
    violations,
  };
};

/**
 * Builds a violation fixture.
 *
 * @param target - Violation target.
 * @returns The violation fixture.
 */
export const violation = (target: string): Procage.Violation => ({
  deniedBy: 'not-granted',
  kind: 'other',
  message: 'denied',
  operation: 'openat',
  pid: magic1,
  process: 'node',
  repeats: magic1,
  target,
});

/**
 * Builds a file-write violation fixture.
 *
 * @param target - Violation target.
 * @returns The violation fixture.
 */
export const writeViolation = (target: string): Procage.Violation => ({
  ...violation(target),
  operation: 'file-write-data',
});

/**
 * Builds a capability gap fixture.
 *
 * @param construct - Missing construct name.
 * @param kind - Gap kind.
 * @returns The gap fixture.
 */
export const capabilityGap = (construct: string, kind: string): Procage.Gap => ({
  accept: [],
  construct,
  kind,
  subject: null,
  target: 'linux',
});

/**
 * Builds the minimal run context needed by sandbox helper functions.
 *
 * @param sandbox - Sandbox bound to the context.
 * @param overrides - Fields to replace.
 * @returns A run context with an inert permission gate.
 */
export const runContext = (
  sandbox: DeepReadonly<Sandbox>,
  overrides: DeepReadonly<Partial<RunContext>> = {},
): RunContext => {
  const gate: PermissionGate = new PermissionGate(
    {
      agent: 'worker',
      id: 'call_test',
      messageID: 'msg_test',
      sessionID: 'ses_test',
    },
    'fs_command',
    (full: string): string => full,
    async (): Promise<void> => {
      await Promise.resolve();
    },
  );
  return {
    commandEnvFiles: [],
    commandEnvVars: {},
    commandPaths: [],
    concurrency: magic4,
    permission: gate,
    permissionFor: (): PermissionGate => gate,
    sandbox,
    signal: new AbortController().signal,
    tmpdir: '/tmp',
    ...overrides,
  };
};
