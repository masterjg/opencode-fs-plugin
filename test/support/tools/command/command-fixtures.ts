import type { ApprovedPath } from '@/tools/command/approved-path.js';
import type { CagedInput } from '@/tools/command/caged-input.js';
import type { CommandViolation } from '@/tools/command/command-violation.js';
import type { ExecOutcome } from '@/tools/command/exec-outcome.js';
import type { NetworkApprovals } from '@/tools/command/network-approvals.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { PreparedCagedCommand } from '@/tools/command/prepared-caged-command.js';
import type { ProcagePolicyDocument } from '@/tools/command/procage-policy-document.js';
import type { ProcagePolicyRule } from '@/tools/command/procage-policy-rule.js';
import type { ResolvedExecutable } from '@/tools/command/resolved-executable.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SpawnOutcome } from '@/tools/command/spawn-outcome.js';
import { ZERO } from '@/core/support/numbers/zero.js';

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

const approvals = (entries: Ro<readonly ApprovedPath[]> = []): NetworkApprovals => {
  const approved: ApprovedPath[] = entries.map((entry: Ro<ApprovedPath>): ApprovedPath => ({ full: entry.full }));
  const resources: string[] = [];
  return {
    approve: (added: Ro<readonly ApprovedPath[]>): void => {
      for (const entry of added) {
        if (approved.every((existing: ApprovedPath): boolean => existing.full !== entry.full)) {
          approved.push({ full: entry.full });
        }
      }
    },
    approved,
    assert: async (resource: string): Promise<void> => {
      await Promise.resolve();
      resources.push(resource);
    },
    resources,
  };
};

const BASE_COMMAND = {
  args: [],
  command: 'true',
  commandPaths: [],
  cwd: '/',
  envVars: {},
  executable: executable(),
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
  spawnOutcome,
  violation,
};
