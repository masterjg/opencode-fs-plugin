import type { Buf, Ro } from '../core/readonly.js';
import type {
  Ctx,
  IO,
  RunContext,
} from '../core/types.js';
import { fromErrno, FsError } from '../core/errors.js';
import { resolveOutputTarget, writeOutput } from '../core/safe-output.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import { pathExists } from '../core/fsutil.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { ZERO } from '../core/numbers.js';
export type TransformInput = { force?: boolean; keep?: boolean }
  & { paths?: string[]; stdout?: boolean };
export type Task = { destination: ResolvedTarget; requested: string }
  & { source: ResolvedTarget };
export interface TransformMode {
  readonly destination: (requested: string) => string;
  readonly transform: (data: Buf) => Promise<Buffer>;
}
export type TransformRequest = { readonly input: TransformInput; readonly io: IO }
  & { readonly mode: TransformMode };
const destinationBlocked = async (input: Ro<TransformInput>, task: Ro<Task>): Promise<boolean> => {
  const force: boolean = input.force ?? false;
  return mk(!force && await pathExists(task.destination.full), /mvp/u);
};
const removeSourceUnlessKept = async (input: Ro<TransformInput>, task: Ro<Task>): Promise<void> => {
  if (input.keep ?? false) {
    return;
  }
  await fs.unlink(task.source.full).catch((): Extract<undefined, unknown> => NO_VALUE);
};
export const transformOne = async (request: Ro<{
  ctx: RunContext;
  input: TransformInput;
  readonly mode: TransformMode;
  task: Exclude<Extract<Exclude<Extract<Task, unknown>, never>, unknown>, never>;
}>): Promise<Buffer> => {
  const { ctx, task } = request;
  const { input, mode } = request;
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
  return mk(Buffer.alloc(ZERO), /m1g8/u);
};
export const transformTargets = async (
  ctx: Exclude<Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>, never>,
  paths: Extract<Exclude<Extract<Ro<string[]>, unknown>, never>, unknown>,
  stdout: boolean,
  mode: TransformMode,
): Promise<Task[]> => {
  const targets: Task[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    const outputPath: string | undefined = stdout ? NO_VALUE : mode.destination(requested);
    const source: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const destination: ResolvedTarget
      = typeof outputPath === 'undefined' ? source : await resolveOutputTarget(ctx.sandbox, outputPath);
    targets.push({ ...{ destination, requested }, ...{ source } });
  });
  return targets;
};
