import * as path from 'node:path';
import type {
  ApprovedPath,
  CommandInput,
  Executable,
  NetworkApprovals,
  PreparedCommand,
} from './command-types.js';
import {
  type BigIntStats,
  constants as fsConstants,
  type Stats,
} from 'node:fs';
import { fs, getRuntime } from '../core/runtime.js';
import type { IO, RunContext } from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { collect } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { isAborted } from './command-cage.js';
import { isSafeExecName } from './command-policy.js';
import { loadEnvFiles } from '../core/env-file.js';
import { NO_VALUE } from '../core/absent.js';
import { resolveCommandEnvVars } from '../core/env.js';
import type { ResolvedTarget } from '../core/sandbox.js';

const probeExecutable = async function probeExecutable(
  command: string,
  directories: DeepReadonly<string[]>,
  index: number,
): Promise<Executable> {
  const directory: string | undefined = directories[index];
  if (typeof directory === 'undefined') {
    throw new FsError(`exec command not found: "${command}"`, 'not-found');
  }
  const candidate: string = path.join(directory, command);
  try {
    await fs.access(candidate, fsConstants.X_OK);

    // A same-named directory passes X_OK but cannot spawn; skip it.
    const stats: Stats = await fs.stat(candidate);
    if (!stats.isFile()) {
      return await probeExecutable(
        command,
        directories,
        index + ONE,
      );
    }
    return { path: candidate, real: await fs.realpath(candidate) };
  } catch {
    return await probeExecutable(
      command,
      directories,
      index + ONE,
    );
  }
};
export const resolveExecutable = async function resolveExecutable(
  command: string,
  commandPaths: readonly string[] = [],
): Promise<Executable> {
  const directories: string[] = [
    ...commandPaths,
    ...(getRuntime().env.PATH ?? '').split(path.delimiter).filter(Boolean),
  ];
  return await probeExecutable(
    command,
    directories,
    ZERO,
  );
};
const createNetworkApprovals = function createNetworkApprovals(ctx: DeepReadonly<RunContext>): NetworkApprovals {
  const resources: string[] = [];
  const approved: { full: string }[] = [];
  return {
    approve: (entries: readonly DeepReadonly<ApprovedPath>[]): void => {
      for (const entry of entries) {
        if (!approved.some((existing: DeepReadonly<{ full: string }>): boolean => existing.full === entry.full)) {
          approved.push({ full: entry.full });
        }
      }
    },
    approved,
    assert: async (resource: string): Promise<void> => {
      await ctx.permissionFor('fs_command_network').assertTrusted([resource]);
      if (!resources.includes(resource)) {
        resources.push(resource);
      }
    },
    resources,
  };
};
const resolveWorkingDirectory = async function resolveWorkingDirectory(
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<CommandInput>,
): Promise<ResolvedTarget> {
  const requested: string = input.cwd ?? '.';

  // Follow a final symlink so the boundary and policy name the canonical path.
  const cwdTarget: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  const cwdStats: Stats | BigIntStats = await ctx.sandbox.stat(cwdTarget.full, requested);
  if (!cwdStats.isDirectory()) {
    throw new FsError(`cwd is not a directory: "${requested}"`, 'not-directory');
  }
  await ctx.permission.assertExternal([{ boundary: cwdTarget.full, target: cwdTarget }]);
  if (isAborted(ctx.signal)) {
    throw new FsError('command interrupted.', 'interrupted');
  }
  return cwdTarget;
};
interface CommandParts {
  readonly args: string[];
  readonly command: string;
  readonly envVars: Record<string, string>;
}

const validateCommand = function validateCommand(input: DeepReadonly<CommandInput>): CommandParts {
  const command: string = input.command.trim();
  if (!isSafeExecName(command)) {
    throw new FsError(`command must be a bare executable name: "${input.command}"`, 'invalid');
  }
  const args: string[] = typeof input.args === 'undefined' ? [] : [...input.args];
  if (args.some((arg: string): boolean => arg.includes('\0'))) {
    throw new FsError('arguments must not contain NUL bytes.', 'invalid');
  }

  // A malformed overlay fails closed before any permission or spawn work.
  const envVars: Record<string, string> = resolveCommandEnvVars(input.envVars, 'envVars');
  return {
    args,
    command,
    envVars,
  };
};

export const prepareCommand = async function prepareCommand({
  ctx,
  input,
}: DeepReadonly<{ ctx: RunContext; input: CommandInput }>): Promise<PreparedCommand> {
  const parts: CommandParts = validateCommand(input);
  await ctx.permission.assertTrusted([parts.command]);
  const cwdTarget: ResolvedTarget = await resolveWorkingDirectory(ctx, input);

  // Read once per call so rotation applies; a denied command never reads one.
  const fileEnvVars: Record<string, string> = await loadEnvFiles(
    ctx.commandEnvFiles,
    ctx.concurrency,
    ctx.signal,
  );
  const executable: Executable = await resolveExecutable(parts.command, ctx.commandPaths);
  const tempDir: string = await fs.mkdtemp(path.join(ctx.tmpdir, 'fs-exec-'));
  const network: NetworkApprovals = createNetworkApprovals(ctx);
  return {
    args: parts.args,
    command: parts.command,
    commandPaths: ctx.commandPaths,
    cwd: cwdTarget.full,
    envVars: parts.envVars,
    executable,
    fileEnvVars,
    network,
    tempDir,
  };
};
export const resolveInputData = async function resolveInputData(
  input: DeepReadonly<CommandInput>,
  io: DeepReadonly<IO>,
): Promise<Buffer | undefined> {
  if (typeof io.stdin !== 'undefined') {
    return await collect(io.stdin);
  }
  if (typeof input.stdin === 'undefined') {
    return NO_VALUE;
  }
  return Buffer.from(input.stdin);
};
