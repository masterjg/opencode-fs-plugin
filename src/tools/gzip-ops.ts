import { fromErrno, FsError } from '../core/errors.js';
import type { IO, RunContext } from '../core/types.js';
import { resolveOutputTarget, writeOutput } from '../core/safe-output.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import { pathExists } from '../core/fsutil.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { ZERO } from '../core/numbers.js';

export interface TransformInput {
  force?: boolean;
  keep?: boolean;
  paths?: string[];
  stdout?: boolean;
}

export interface Task {
  destination: ResolvedTarget;
  requested: string;
  source: ResolvedTarget;
}

export interface TransformMode {
  readonly destination: (requested: string) => string;
  readonly transform: (data: DeepReadonly<Buffer>) => Promise<Buffer>;
}

export interface TransformRequest {
  readonly input: TransformInput;
  readonly io: IO;
  readonly mode: TransformMode;
}

/**
 * Checks whether an existing destination blocks a file transform.
 *
 * @param input - Tool input.
 * @param task - Resolved task.
 * @returns True when the output exists and force is not set.
 */
const destinationBlocked = async (
  input: DeepReadonly<TransformInput>,
  task: DeepReadonly<Task>,
): Promise<boolean> => {
  const force: boolean = input.force ?? false;
  return !force && await pathExists(task.destination.full);
};

/**
 * Removes the source file unless keep was requested.
 *
 * @param input - Tool input.
 * @param task - Resolved task.
 * @returns Nothing.
 */
const removeSourceUnlessKept = async (input: DeepReadonly<TransformInput>, task: DeepReadonly<Task>): Promise<void> => {
  if (input.keep ?? false) {
    return;
  }
  await fs.unlink(task.source.full).catch((): undefined => NO_VALUE);
};

/**
 * Reads one source, transforming and then writing it.
 *
 * @param call - Run context, resolved task, tool input and direction.
 * @returns Transformed bytes, or an empty buffer in file mode.
 */
export const transformOne = async ({
  ctx,
  task,
  input,
  mode,
}: DeepReadonly<{
  ctx: RunContext;
  input: TransformInput;
  mode: TransformMode;
  task: Task;
}>): Promise<Buffer> => {
  const data: Buffer = await fs.readFile(task.source.full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
  const result: Buffer = await mode.transform(data);
  if (input.stdout ?? false) {
    return result;
  }
  if (await destinationBlocked(input, task)) {
    throw new FsError(`Output exists: "${task.destination.full}"`, 'exists');
  }
  await writeOutput(
    task.destination.full,
    result,
    { mode: OCTAL_666, signal: ctx.signal },
  );
  await removeSourceUnlessKept(input, task);
  return Buffer.alloc(ZERO);
};

/**
 * Resolves the source and destination of every input path.
 *
 * @param ctx - Run context.
 * @param paths - Requested input paths.
 * @param stdout - Whether output goes to stdout.
 * @param mode - Direction-specific transform.
 * @returns Resolved tasks.
 */
export const transformTargets = async (
  ctx: DeepReadonly<RunContext>,
  paths: DeepReadonly<string[]>,
  stdout: boolean,
  mode: TransformMode,
): Promise<Task[]> => {
  const targets: Task[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    const outputPath: string | undefined = stdout ? NO_VALUE : mode.destination(requested);
    const source: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const destination: ResolvedTarget
      = typeof outputPath === 'undefined' ? source : await resolveOutputTarget(ctx.sandbox, outputPath);
    targets.push({
      destination,
      requested,
      source,
    });
  });
  return targets;
};
