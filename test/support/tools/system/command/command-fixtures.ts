import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { Rule as ProcagePolicyRule } from '@/tools/system/command/procage/policy/rule.js';
import type { ResolvedExecutable } from '@/tools/system/command/execution/resolved-executable.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/spawn-outcome.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

type PartialRo<T> = Ro<Partial<T>>;

const TIMEOUT_MS = 1_000;

const violation = (overrides: PartialRo<CommandViolation> = {}): CommandViolation => ({
  deniedBy: 'not-granted',
  kind: 'write',
  message: 'denied',
  operation: 'file-write-data',
  pid: ONE,
  process: 'child',
  repeats: ONE,
  target: '/tmp/outside',
  ...overrides,
});

const spawnOutcome = (overrides: PartialRo<SpawnOutcome> = {}): SpawnOutcome => ({
  exitCode: ZERO,
  signal: null,
  stderr: Buffer.alloc(ZERO),
  stdout: Buffer.alloc(ZERO),
  timedOut: false,
  ...overrides,
});

const outcome = (overrides: PartialRo<ExecOutcome> = {}): ExecOutcome => ({
  aborted: false,
  exitCode: ZERO,
  networkMode: 'disabled',
  signal: null,
  stderr: Buffer.alloc(ZERO),
  stdout: Buffer.alloc(ZERO),
  timedOut: false,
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
