import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { Rule as ProcagePolicyRule } from '@/tools/system/command/procage/policy/rule.js';
import type { ResolvedExecutable } from '@/tools/system/command/execution/resolved-executable.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/spawn-outcome.js';

type PartialRo<T> = Ro<Partial<T>>;

const EMPTY_OUTPUT_LENGTH = 0;
const TIMEOUT_MS = 1_000;
const VIOLATION_PID = 1;
const VIOLATION_REPEATS = 1;

const violation = (overrides: PartialRo<CommandViolation> = {}): CommandViolation => ({
  deniedBy: 'not-granted',
  kind: 'write',
  message: 'denied',
  operation: 'file-write-data',
  pid: VIOLATION_PID,
  process: 'child',
  repeats: VIOLATION_REPEATS,
  target: '/tmp/outside',
  ...overrides,
});

/** Builds default spawn outcome fields. */
const spawnDefaults = (): Readonly<{
  readonly exitCode: number;
  readonly signal: null;
  readonly stderr: Buffer;
  readonly stdout: Buffer;
  readonly timedOut: boolean;
}> => ({
  exitCode: ExitCodes.success,
  signal: null,
  stderr: Buffer.alloc(EMPTY_OUTPUT_LENGTH),
  stdout: Buffer.alloc(EMPTY_OUTPUT_LENGTH),
  timedOut: false,
});

const spawnOutcome = (overrides: PartialRo<SpawnOutcome> = {}): SpawnOutcome => ({
  ...spawnDefaults(),
  ...overrides,
});

const outcome = (overrides: PartialRo<ExecOutcome> = {}): ExecOutcome => ({
  aborted: false,
  ...spawnDefaults(),
  networkMode: 'disabled',
  violations: [],
  ...overrides,
});

const executable = (overrides: PartialRo<ResolvedExecutable> = {}): ResolvedExecutable => ({
  path: '/bin/true',
  real: '/bin/true',
  ...overrides,
});

/** Builds a permission gate with a custom external assertion. */
const gate = function gate(assertExternal: PermissionGate['assertExternal']): PermissionGate {
  return {
    assert: async (): Promise<void> => await Promise.resolve(),
    assertExternal,
    assertTrusted: async (): Promise<void> => await Promise.resolve(),
    rules: async (): Promise<[]> => await Promise.resolve([]),
  };
};

const allowGate: PermissionGate = gate(async (): Promise<void> => await Promise.resolve());

const rejectGate: PermissionGate = gate(async (): Promise<void> => {
  await Promise.resolve();
  throw new Error('denied');
});

const approvals = (entries: Ro<readonly ApprovedPath[]> = []): NetworkApprovals => new NetworkApprovals(
  allowGate,
  entries,
);

const BASE_COMMAND = {
  args: [],
  command: 'true',
  commandPaths: [],
  cwd: '/',
  envVars: {},
  executable: executable(),
  externalGlobs: [],
  externalRoots: [],
  fileEnvVars: {},
  tempDir: '/tmp/fs-exec-test',
};

const cagedInput = (overrides: PartialRo<CagedInput> = {}): CagedInput => ({
  ...BASE_COMMAND,
  allowed: [],
  input: NO_VALUE,
  timeoutMs: TIMEOUT_MS,
  ...overrides,
});

const prepared = (overrides: PartialRo<PreparedCagedCommand> = {}): PreparedCagedCommand => ({
  ...BASE_COMMAND,
  network: approvals(),
  ...overrides,
});

const policyDocument = (): ProcagePolicyDocument => {
  const rules: ProcagePolicyRule[] = [];
  return {
    fs: rules,
    ipc: Object.fromEntries([['unix_sockets', []]]),
    net: 'none',
  };
};

const env = (entries: readonly (readonly [string, string])[]): Record<string, string> => Object.fromEntries(entries);

const ipc = (sockets: unknown): Readonly<Record<string, unknown>> => Object.fromEntries([['unix_sockets', sockets]]);

/** Shared command tool fixture builders. */
export const commandFixtures = {
  approvals,
  cagedInput,
  env,
  executable,
  ipc,
  outcome,
  policyDocument,
  prepared,
  rejectGate,
  spawnOutcome,
  violation,
};
