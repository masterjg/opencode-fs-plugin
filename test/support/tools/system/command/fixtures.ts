import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { gates as commandGates } from '@support/tools/system/command/gates.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { Rule as ProcagePolicyRule } from '@/tools/system/command/procage/policy/rule.js';
import type { ResolvedExecutable } from '@/tools/system/command/execution/resolved-executable.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

type PartialRo<T> = Ro<Partial<T>>;

const EMPTY_OUTPUT_LENGTH = 0;

const TIMEOUT_MS = 1_000;

const VIOLATION_PID = 1;

const VIOLATION_REPEATS = 1;

/**
 * Handles the violation operation.
 *
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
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

/**
 * Builds default spawn outcome fields.
 *
 * @returns The resulting value.
 */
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

/**
 * Handles the spawn outcome operation.
 *
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
const spawnOutcome = (overrides: PartialRo<SpawnOutcome> = {}): SpawnOutcome => ({
  ...spawnDefaults(),
  ...overrides,
});

/**
 * Handles the outcome operation.
 *
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
const outcome = (overrides: PartialRo<ExecOutcome> = {}): ExecOutcome => ({
  aborted: false,
  ...spawnDefaults(),
  networkMode: 'disabled',
  violations: [],
  ...overrides,
});

/**
 * Handles the executable operation.
 *
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
const executable = (overrides: PartialRo<ResolvedExecutable> = {}): ResolvedExecutable => ({
  path: '/bin/true',
  real: '/bin/true',
  ...overrides,
});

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

/**
 * Handles the caged input operation.
 *
 * @param overrides The overrides argument.
 * @returns The resulting value.
 */
const cagedInput = (overrides: PartialRo<CagedInput> = {}): CagedInput => ({
  ...BASE_COMMAND,
  allowed: [],
  input: NO_VALUE,
  timeoutMs: TIMEOUT_MS,
  ...overrides,
});

/**
 * Handles the prepared operation.
 *
 * @param overrides The overrides input.
 * @returns The resulting value.
 */
const prepared = (overrides: PartialRo<PreparedCagedCommand> = {}): PreparedCagedCommand => ({
  ...BASE_COMMAND,
  network: commandGates.approvals(),
  ...overrides,
});

/**
 * Handles the policy document operation.
 *
 * @returns The resulting value.
 */
const policyDocument = (): ProcagePolicyDocument => {
  const rules: ProcagePolicyRule[] = [];
  return {
    fs: rules,
    ipc: Object.fromEntries([['unix_sockets', []]]),
    net: 'none',
  };
};

/**
 * Handles the env operation.
 *
 * @param entries The entries input.
 * @returns The resulting value.
 */
const env = (entries: readonly (readonly [string, string])[]): Record<string, string> => Object.fromEntries(entries);

/**
 * Handles the ipc operation.
 *
 * @param sockets The sockets input.
 * @returns The resulting value.
 */
const ipc = (sockets: unknown): Readonly<Record<string, unknown>> => Object.fromEntries([['unix_sockets', sockets]]);

/**
 * Shared command tool fixture builders.
 */
export const fixtures = {
  approvals: commandGates.approvals,
  cagedInput,
  env,
  executable,
  ipc,
  neverResolvingGate: commandGates.neverResolvingGate,
  outcome,
  policyDocument,
  prepared,
  rejectGate: commandGates.rejectGate,
  rejectTrustedGate: commandGates.rejectTrustedGate,
  spawnOutcome,
  violation,
};
