import {
  fromErrno,
  FsError,
  isMissing,
} from '../core/errors.js';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { resolveCreate } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { ZERO } from '../core/numbers.js';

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
const existingDirectory = function existingDirectory(requested: string, input: Ro<MkdirOptions>): MkdirOutcome {
  if (!(input.parents ?? false)) {
    throw new FsError(`Already exists: "${requested}"`, 'exists');
  }
  return { created: false, summary: `Directory already exists (no-op): ${requested}\n` };
};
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
const createOne = async function createOne(
  ctx: Ctx,
  requested: string,
  input: Ro<MkdirOptions>,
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
export const createDirectories = async function createDirectories(
  ctx: Ctx,
  directories: readonly string[],
  input: Ro<MkdirOptions>,
  mode: number | undefined,
): Promise<{ readonly created: boolean; readonly summaries: string[] }> {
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
