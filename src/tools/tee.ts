import {
  boolField,
  closedObject,
  defineTool,
  pathsField,
  textField,
} from '../core/text-tool.js';
import type { IO, RunContext } from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  outputBoundary,
  resolveOutputTarget,
  writeOutput,
} from '../core/safe-output.js';
import assert from 'node:assert/strict';
import { collect } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mapLimit } from '../core/parallel.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import { pathsFrom } from '../core/aliases.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Static } from '@sinclair/typebox';

interface OutputTarget {
  readonly requested: string;
  readonly target: ResolvedTarget;
}

interface TeeResult {
  exitCode: typeof ZERO;
  metadata: { append: boolean; files: string[] };
  stdout: Buffer;
}

const inputSchema = closedObject({
  append: boolField('Append instead of overwriting (`-a`).'),
  content: textField('Text to write when no stdin is available.'),
  path: textField('Alias for a single element of `paths`.', ONE),
  paths: pathsField('Files to write. Empty means pass through only.'),
});

/**
 * Selects the content buffer from the explicit text or stdin.
 *
 * @param input - Tool input. @param io - IO streams. @returns The bytes to write.
 */
const teeData = async (input: DeepReadonly<Static<typeof inputSchema>>, io: DeepReadonly<IO>): Promise<Buffer> => {
  if (typeof input.content !== 'undefined') {
    return Buffer.from(input.content, 'utf8');
  }
  const stdin: AsyncIterable<Buffer> | undefined = io.stdin;
  assert(typeof stdin !== 'undefined');
  return await collect(stdin);
};

/**
 * Resolves output targets and asserts write access.
 *
 * @param ctx - Run context. @param paths - Requested output paths. @returns Resolved output targets.
 */
const resolveTargets = async (ctx: DeepReadonly<RunContext>, paths: readonly string[]): Promise<OutputTarget[]> => {
  /**
   * Resolves one requested output path.
   *
   * @param requested - Requested output path. @returns The resolved output target.
   */
  const resolveOne = async (requested: string): Promise<OutputTarget> => ({
    requested,
    target: await resolveOutputTarget(ctx.sandbox, requested),
  });
  const targets: OutputTarget[] = await mapLimit(
    paths,
    ctx.concurrency,
    resolveOne,
    ctx.signal,
  );
  await ctx.permission.assert(
    targets.map(({ target }: DeepReadonly<OutputTarget>): { boundary: string; target: ResolvedTarget } => ({
      boundary: outputBoundary(target.full),
      target,
    })),
  );
  return targets;
};

/**
 * Writes the buffer to every resolved target.
 *
 * @param ctx - Run context. @param targets - Resolved output targets. @param data - Bytes to write.
 * @param options - Write options. @returns Nothing when every write succeeds.
 */
const writeTargets = async (
  ctx: DeepReadonly<RunContext>,
  targets: DeepReadonly<OutputTarget[]>,
  data: DeepReadonly<Buffer>,
  options: DeepReadonly<{ append: boolean }>,
): Promise<void> => {
  await eachSequential(targets, async (target): Promise<void> => {
    await writeOutput(target.target.full, data, {
      append: options.append,
      mode: OCTAL_666,
      signal: ctx.signal,
    });
  });
};

export const teeTool = defineTool(
  'filter',
  'tee',
  'Copy stdin to one or more files and stdout with Linux `tee` semantics (`-a`). '
  + 'Use `content` when calling it outside a pipe.',
  inputSchema,
  async (ctx, input, io): Promise<TeeResult> => {
    const paths: string[] = pathsFrom(input) ?? [];
    if (paths.length === ZERO && typeof input.content === 'undefined' && typeof io.stdin === 'undefined') {
      throw new FsError('tee needs files, content, or stdin.', 'invalid');
    }
    const data: Buffer = await teeData(input, io);
    const targets: OutputTarget[] = await resolveTargets(ctx, paths);
    await writeTargets(
      ctx,
      targets,
      data,
      { append: input.append ?? false },
    );
    return {
      exitCode: ZERO,
      metadata: { append: input.append ?? false, files: paths },
      stdout: data,
    };
  },
  true,
);
