import type * as Procage from 'procage';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { ExecOutcome } from '../../src/tools/command.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { PermissionGate } from '../../src/core/permissions.js';
import type { RunContext } from '../../src/core/types.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** An empty result buffer shared by the fixture builders. */
const EMPTY: Buffer = Buffer.alloc(mv('magic0'));

/** Builds an exec outcome with defaults. */
export const outcome = (overrides: DeepReadonly<Partial<ExecOutcome>> = {}): ExecOutcome => {
  const base: ExecOutcome = {
    ...{ aborted: false, exitCode: mv('magic0') },
    ...{ networkMode: 'disabled', signal: null },
    ...{ stderr: EMPTY, stdout: EMPTY },
    ...{ timedOut: false, violations: [] },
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

/** Builds a violation fixture. */
export const violation = (target: string): Procage.Violation => ({
  ...{ deniedBy: 'not-granted', kind: 'other' },
  ...{ message: 'denied', operation: 'openat' },
  ...{ pid: mv('magic1'), process: 'node' },
  ...{ repeats: mv('magic1'), target },
});

/** Builds a file-write violation fixture. */
export const writeViolation = (target: string): Procage.Violation => ({
  ...violation(target),
  operation: 'file-write-data',
});

/** Builds a capability gap fixture. */
export const capabilityGap = (construct: string, kind: string): Procage.Gap => ({
  ...{ accept: [], construct },
  ...{ kind, subject: null },
  ...{ target: 'linux' },
});

/** Builds the minimal run context needed by sandbox helper functions. */
export const runContext = (
  sandbox: DeepReadonly<Sandbox>,
  overrides: DeepReadonly<Partial<RunContext>> = {},
): RunContext => {
  const caller = {
    ...{ agent: 'worker', id: 'call_test' },
    ...{ messageID: 'msg_test', sessionID: 'ses_test' },
  };
  const gate: PermissionGate = new PermissionGate(
    caller,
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
    concurrency: mv('magic4'),
    permission: gate,
    permissionFor: (): PermissionGate => gate,
    sandbox,
    signal: new AbortController().signal,
    tmpdir: '/tmp',
    ...overrides,
  };
};
