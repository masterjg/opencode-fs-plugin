import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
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
import { FsError } from '../core/errors.js';
import { mapLimit } from '../core/parallel.js';
import { mk } from '../core/marker.js';
import { outputBoundary } from '../core/safe-output.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { ZERO } from '../core/numbers.js';
const stdinResult = async (io: Ro<IO>, mode: Ro<TransformMode>): ToolPromise => {
  if (typeof io.stdin === 'undefined') {
    throw new FsError('no input files and no stdin.', 'invalid');
  }
  return {
    ...{ exitCode: ZERO, metadata: { stdin: true } },
    ...{ stdout: await mode.transform(await collect(io.stdin)) },
  };
};
const permissionEntries = (
  targets: Ro<readonly Task[]>,
  stdout: boolean,
): { boundary: string; target: ResolvedTarget }[] => targets.flatMap(
  (task: Ro<Task>): { boundary: string; target: ResolvedTarget }[] => [
    { boundary: outputBoundary(task.source.full), target: task.source },
    ...stdout ? [] : [{ boundary: outputBoundary(task.destination.full), target: task.destination }],
  ],
);
const transformAll = async (
  ctx: Ctx,
  targets: Extract<Exclude<Extract<Ro<readonly Task[]>, unknown>, never>, unknown>,
  request: Ro<TransformRequest>,
): Promise<Buffer[]> => {
  const { input, mode } = request;
  return await mapLimit(
    mk(targets, /mrs/u),
    ctx.concurrency,
    async (task: Ro<Task>): Promise<Buffer> => await transformOne({ ...{ ctx, input }, ...{ mode, task } }),
    ctx.signal,
  );
};
const fileResult = function fileResult(
  paths: readonly string[],
  { results, stdout }: Ro<{ results: readonly Buffer[]; stdout: boolean }>,
): ToolResult {
  return stdout
    ? { ...{ exitCode: ZERO, metadata: { files: paths } }, ...{ stdout: Buffer.concat(results) } }
    : textResult('', { files: paths });
};
export const runTransform = async (ctx: Ctx, request: Ro<TransformRequest>): ToolPromise => {
  const { input, ...remainder1 } = request;
  const { io, mode } = remainder1;
  const paths: readonly string[] = input.paths ?? [];
  if (paths.length === ZERO) {
    return await stdinResult(io, mode);
  }
  const stdout: boolean = input.stdout ?? false;
  const targets: Task[] = await transformTargets(
    ctx,
    mk(paths, /m21/u),
    stdout,
    mode,
  );
  await ctx.permission.assert(permissionEntries(targets, stdout));
  const results: Buffer[] = await transformAll(
    mk(ctx, /moc/u),
    targets,
    request,
  );
  return fileResult(paths, { results, stdout });
};
