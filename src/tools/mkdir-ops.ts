import {
  fromErrno,
  FsError,
  isMissing,
} from '../core/errors.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { resolveCreate } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';
import { ZERO } from '../core/numbers.js';

/** Directory options used while creating paths. */
export interface MkdirOptions {
  parents?: boolean;
  verbose?: boolean;
}

interface PathState {
  exists: boolean;
  isDirectory: boolean;
}

interface MkdirOutcome {
  readonly created: boolean;
  readonly summary: string;
}

/**
 * Handle a destination that already exists as a directory.
 *
 * @param requested - Requested path.
 * @param input - Tool input.
 * @returns Creation status and any verbose line.
 */
const existingDirectory = function existingDirectory(
  requested: string,
  input: DeepReadonly<MkdirOptions>,
): MkdirOutcome {
  if (!(input.parents ?? false)) {
    throw new FsError(`Already exists: "${requested}"`, 'exists');
  }
  return { created: false, summary: `Directory already exists (no-op): ${requested}\n` };
};

/**
 * Inspect one path without failing on a missing target.
 *
 * @param full - Resolved path.
 * @returns Existence and directory flag.
 */
const pathState = async function pathState(full: string): Promise<PathState> {
  try {
    return { exists: true, isDirectory: (await fs.lstat(full)).isDirectory() };
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw fromErrno(error, 'access');
    }
    return { exists: false, isDirectory: false };
  }
};

/**
 * Create the directory, mapping OS errors.
 *
 * @param full - Resolved path.
 * @param recursive - Whether to create missing parents.
 * @param mode - Parsed permission mode.
 * @returns Resolves once the directory exists.
 */
const makeDirectory = async function makeDirectory(
  full: string,
  recursive: boolean,
  mode: number | undefined,
): Promise<void> {
  try {
    await fs.mkdir(full, { recursive, ...typeof mode === 'undefined' ? {} : { mode } });
  } catch (error: unknown) {
    throw fromErrno(error);
  }
};

/**
 * Create one requested directory.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param input - Tool input.
 * @param mode - Parsed permission mode.
 * @returns Whether a directory was created and any verbose line.
 */
const createOne = async function createOne(
  ctx: DeepReadonly<RunContext>,
  requested: string,
  input: DeepReadonly<MkdirOptions>,
  mode: number | undefined,
): Promise<MkdirOutcome> {
  const target: ResolvedTarget = await resolveCreate(ctx, requested);
  const state: PathState = await pathState(target.full);
  if (state.exists && state.isDirectory) {
    return existingDirectory(requested, input);
  }
  if (state.exists) {
    throw new FsError(`Already exists and is not a directory: "${requested}"`, 'exists');
  }
  await makeDirectory(
    target.full,
    input.parents ?? false,
    mode,
  );
  return { created: true, summary: input.verbose ?? false ? `Directory created: ${requested}\n` : '' };
};

/**
 * Create every requested directory.
 *
 * @param ctx - Run context.
 * @param directories - Requested directory paths.
 * @param input - Tool input.
 * @param mode - Parsed permission mode.
 * @returns Whether any directory was created and verbose lines.
 */
export const createDirectories = async (
  ctx: DeepReadonly<RunContext>,
  directories: readonly string[],
  input: DeepReadonly<MkdirOptions>,
  mode: number | undefined,
): Promise<{ readonly created: boolean; readonly summaries: string[] }> => {
  const summaries: string[] = [];
  let createdAny: boolean = false;
  await eachSequential(directories, async (requested): Promise<void> => {
    const outcome: MkdirOutcome = await createOne(
      ctx,
      requested,
      input,
      mode,
    );
    createdAny ||= outcome.created;
    if (outcome.summary.length > ZERO) {
      summaries.push(outcome.summary);
    }
  });
  return { created: createdAny, summaries };
};
