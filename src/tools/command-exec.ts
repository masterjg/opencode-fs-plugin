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

/**
 * Builds caged input from a prepared command.
 *
 * @param input - Command input.
 * @param prepared - Prepared command parts.
 * @param inputData - Resolved stdin bytes.
 * @returns Caged input without the network plan.
 */
const cagedInput = (
  input: DeepReadonly<CommandInput>,
  prepared: DeepReadonly<PreparedCommand>,
  inputData: DeepReadonly<Buffer> | undefined,
): Omit<CagedInput, 'network'> => ({
  allowed: prepared.network.approved,
  args: [...prepared.args],
  command: prepared.command,
  commandPaths: prepared.commandPaths,
  cwd: prepared.cwd,
  envVars: prepared.envVars,
  executable: prepared.executable,
  fileEnvVars: prepared.fileEnvVars,
  input: inputData,
  tempDir: prepared.tempDir,
  timeoutMs: input.timeoutMs ?? NUMBER_120000,
});

export const executeCommand = async function executeCommand(
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<CommandInput>,
  io: DeepReadonly<IO>,
): Promise<CommandResult> {
  const prepared: PreparedCommand = await prepareCommand({ ctx, input });
  try {
    const inputData: Buffer | undefined = await resolveInputData(input, io);
    const base: Omit<CagedInput, 'network'> = cagedInput(
      input,
      prepared,
      inputData,
    );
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
