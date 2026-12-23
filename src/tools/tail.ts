import {
  collect,
  inputStream,
  readFiles,
} from '../core/stream.js';
import {
  followOutput,
  type Input,
  inputSchema,
  tailBuffer,
  type TailView,
} from './tail-follow.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import {
  ONE,
  TEN,
  ZERO,
} from '../core/numbers.js';
import assert from 'node:assert/strict';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import type { ResolvedTarget } from '../core/sandbox.js';

interface Target {
  full: string;
  requested: string;
  target: ResolvedTarget;
}

/** Rejects mutually exclusive count options. @param input - Tool input. */
const assertCountOptions = (input: DeepReadonly<Input>): void => {
  if (typeof input.lines !== 'undefined' && typeof input.bytes !== 'undefined') {
    throw new FsError('tail accepts either lines or bytes, not both.', 'invalid');
  }
};

/**
 * Resolves one target, allowing creation only in follow mode.
 *
 * @param ctx - Run context. @param requested - Requested path.
 * @param allowMissing - Whether a missing path may be created. @returns Resolved target.
 */
const resolveTarget = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  allowMissing: boolean,
): Promise<Target> => {
  const target: ResolvedTarget = await ctx.sandbox
    .resolveFollow(requested)
    .catch(async (error: unknown): Promise<ResolvedTarget> => {
      if (allowMissing && error instanceof FsError && error.code === 'not-found') {
        return await ctx.sandbox.resolveForCreate(requested);
      }
      throw error;
    });
  return {
    full: target.full,
    requested,
    target,
  };
};

/** Builds a file header line. @param requested - Requested path. @returns Header bytes. */
const header = function header(requested: string): Buffer {
  return Buffer.from(`==> ${requested} <==\n`);
};

/**
 * Decides whether a file header is printed.
 *
 * @param count - Number of targets. @param input - Tool input. @returns True when a header is printed.
 */
const needsHeader = (count: number, input: DeepReadonly<Input>): boolean => {
  const notQuiet: boolean = !(input.quiet ?? false);
  const multi: boolean = count > ONE || (input.verbose ?? false);
  return notQuiet && multi;
};

/**
 * Renders stdin or one block per target.
 *
 * @param targets - Resolved targets. @param view - Output settings. @param io - IO streams.
 * @returns Rendered output chunks.
 */
const readOutput = async (
  targets: DeepReadonly<Target[]>,
  view: DeepReadonly<TailView>,
  io: DeepReadonly<IO>,
): Promise<Buffer[]> => {
  const output: Buffer[] = [];
  if (targets.length === ZERO) {
    output.push(tailBuffer(await collect(inputStream([], io.stdin)), view));
  }
  await eachSequential(targets, async (target): Promise<void> => {
    if (needsHeader(targets.length, view.input)) {
      output.push(header(target.requested));
    }
    output.push(tailBuffer(await collect(readFiles([target.full])), view));
  });
  return output;
};

/**
 * Outputs the trailing part of files or stdin.
 *
 * @param ctx - Run context. @param input - Tool input. @param io - IO streams. @returns Selected text.
 */
const viewFor = (input: DeepReadonly<Input>): TailView => ({ count: input.bytes ?? input.lines ?? TEN, input });

const followTarget = (targets: DeepReadonly<Target[]>): Target => {
  if (targets.length !== ONE) {
    throw new FsError('follow requires exactly one file.', 'invalid');
  }
  const target: Target | undefined = targets[ZERO];
  assert(typeof target !== 'undefined');
  return target;
};

const resolveTailTargets = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
): Promise<Target[]> => {
  const paths: readonly string[] = input.paths ?? [];
  const targets: Target[] = await Promise.all(
    paths.map(async (requested: string): Promise<Target> => await resolveTarget(
      ctx,
      requested,
      input.follow ?? false,
    )),
  );
  if (targets.length > ZERO) {
    await ctx.permission.assert(
      targets.map(({ target }: DeepReadonly<Target>): { boundary: string; target: ResolvedTarget } => ({
        boundary: target.full,
        target,
      })),
    );
  }
  return targets;
};

const run = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  io: DeepReadonly<IO>,
): Promise<ToolResult> => {
  assertCountOptions(input);
  const view: TailView = viewFor(input);
  const paths: readonly string[] = input.paths ?? [];
  const targets: Target[] = await resolveTailTargets(ctx, input);
  if (input.follow ?? false) {
    const target: Target = followTarget(targets);
    return textResult(Buffer.concat(await followOutput(
      ctx,
      target,
      view,
    )).toString('utf8'), { paths });
  }
  return textResult(Buffer.concat(await readOutput(
    targets,
    view,
    io,
  )).toString('utf8'), { paths });
};
export const tailTool = {
  description:
    'Output the last part of files or stdin with Linux `tail` semantics (`-n`, `-n +N`, `-c`, `-q`, `-v`). '
    + 'Bounded follow mode (`-f`) requires one file and a timeout.',
  mutates: false,
  name: 'tail',
  pipeable: 'filter',
  run,
  schema: inputSchema,
} satisfies ToolSpec<Input>;
