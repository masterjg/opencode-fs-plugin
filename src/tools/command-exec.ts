import type {
  CagedInput,
  CommandInput,
  CommandResult,
  ExecOutcome,
  NetworkAttempt,
  PreparedCommand,
} from './command-types.js';
import {
  commandResult,
  discoverExternalPaths,
  filterViolations,
  isSandboxBlocked,
} from './command-result.js';
import type { IO, RunContext } from '../core/types.js';
import {
  prepareCommand,
  resolveExecutable,
  resolveInputData,
} from './command-prepare.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { NUMBER_120000 } from '../core/numbers.js';
import { runAttempts } from './command-run.js';

export {
  addCommandRoots,
  blockedHint,
  isSafeExecName,
  proxyGapReason,
  type PolicyDocument,
} from './command-policy.js';
export {
  discoverExternalPaths,
  filterViolations,
  isSandboxBlocked,
};
export { resolveExecutable };
export type { ExecOutcome };

export const executeCommand = async function executeCommand(
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<CommandInput>,
  io: DeepReadonly<IO>,
): Promise<CommandResult> {
  const prepared: PreparedCommand = await prepareCommand({ ctx, input });
  try {
    const inputData: Buffer | undefined = await resolveInputData(input, io);
    const {
      command,
      executable,
      args,
      cwd,
      tempDir,
      commandPaths,
      fileEnvVars,
      envVars,
      network,
    }: PreparedCommand
      = prepared;
    const base: Omit<CagedInput, 'network'> = {
      allowed: network.approved,
      args,
      command,
      commandPaths,
      cwd,
      envVars,
      executable,
      fileEnvVars,
      input: inputData,
      tempDir,
      timeoutMs: input.timeoutMs ?? NUMBER_120000,
    };
    const attempt: NetworkAttempt = await runAttempts(
      ctx,
      base,
      prepared.network,
    );
    return commandResult({
      attempt,
      invocation: { args: prepared.args, command: prepared.command },
      io,
      network: prepared.network,
    });
  } finally {
    try {
      await fs.rm(prepared.tempDir, { force: true, recursive: true });
    } catch {}
  }
};
