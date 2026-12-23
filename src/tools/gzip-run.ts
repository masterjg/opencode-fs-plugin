import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import {
  type Task,
  type TransformMode,
  transformOne,
  type TransformRequest,
  transformTargets,
} from './gzip-ops.js';
import { collect } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { mapLimit } from '../core/parallel.js';
import { outputBoundary } from '../core/safe-output.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { ZERO } from '../core/numbers.js';

/**
 * Handles a stdin transform request.
 *
 * @param io - Tool streams.
 * @param mode - Direction-specific transform.
 * @returns The command result.
 */
const stdinResult = async (
  io: DeepReadonly<IO>,
  mode: DeepReadonly<TransformMode>,
): Promise<ToolResult> => {
  if (typeof io.stdin === 'undefined') {
    throw new FsError('no input files and no stdin.', 'invalid');
  }
  return {
    exitCode: ZERO,
    metadata: { stdin: true },
    stdout: await mode.transform(await collect(io.stdin)),
  };
};

/**
 * Builds permission checks for source and destination targets.
 *
 * @param targets - Resolved tasks.
 * @param stdout - Whether output goes to stdout.
 * @returns Permission entries.
 */
const permissionEntries = (
  targets: DeepReadonly<readonly Task[]>,
  stdout: boolean,
): { boundary: string; target: ResolvedTarget }[] => targets.flatMap(
  (task: DeepReadonly<Task>): { boundary: string; target: ResolvedTarget }[] => [
    { boundary: outputBoundary(task.source.full), target: task.source },
    ...stdout ? [] : [{ boundary: outputBoundary(task.destination.full), target: task.destination }],
  ],
);

/**
 * Transforms every resolved task in bounded parallel.
 *
 * @param ctx - Run context.
 * @param targets - Resolved tasks.
 * @param request - Tool input, streams and direction.
 * @returns Transformed buffers in task order.
 */
const transformAll = async (
  ctx: DeepReadonly<RunContext>,
  targets: DeepReadonly<readonly Task[]>,
  request: DeepReadonly<TransformRequest>,
): Promise<Buffer[]> => {
  const { input, mode } = request;
  return await mapLimit(
    targets,
    ctx.concurrency,
    async (task: DeepReadonly<Task>): Promise<Buffer> => await transformOne({
      ctx,
      input,
      mode,
      task,
    }),
    ctx.signal,
  );
};

/**
 * Builds the file-mode result or stdout result.
 *
 * @param paths - Requested input paths.
 * @param output - Transformed buffers and stdout flag.
 * @returns The command result.
 */
const fileResult = function fileResult(
  paths: readonly string[],
  { results, stdout }: DeepReadonly<{ results: readonly Buffer[]; stdout: boolean }>,
): ToolResult {
  return stdout
    ? {
      exitCode: ZERO,
      metadata: { files: paths },
      stdout: Buffer.concat(results),
    }
    : textResult('', { files: paths });
};

/**
 * Runs the shared stdin/file transform pipeline.
 *
 * @param ctx - Run context.
 * @param request - Tool input, IO streams and direction.
 * @returns Command result.
 */
export const runTransform = async (
  ctx: DeepReadonly<RunContext>,
  request: DeepReadonly<TransformRequest>,
): Promise<ToolResult> => {
  const {
    input,
    io,
    mode,
  } = request;
  const paths: readonly string[] = input.paths ?? [];
  if (paths.length === ZERO) {
    return await stdinResult(io, mode);
  }
  const stdout: boolean = input.stdout ?? false;
  const targets: Task[] = await transformTargets(
    ctx,
    paths,
    stdout,
    mode,
  );
  await ctx.permission.assert(permissionEntries(targets, stdout));
  const results: Buffer[] = await transformAll(
    ctx,
    targets,
    request,
  );
  return fileResult(paths, { results, stdout });
};
