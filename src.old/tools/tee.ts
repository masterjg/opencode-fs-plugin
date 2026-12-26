import type { Buf, Ro } from '../core/readonly.js';
import type {
  Ctx,
  IO,
  ToolSpec,
} from '../core/types.js';
import { optionalStringArray, PATHS_ALIAS_FIELD } from '../core/schema-fields.js';
import {
  outputBoundary,
  resolveOutputTarget,
  writeOutput,
} from '../core/safe-output.js';
import {
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import assert from 'node:assert/strict';
import { collect } from '../core/stream.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mapLimit } from '../core/parallel.js';
import { mutatingFilterTool } from '../core/tool-spec.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import { pathsFrom } from '../core/aliases.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Static } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';

interface OutputTarget {
  readonly requested: string;
  readonly target: ResolvedTarget;
}
type TeeResult = { exitCode: typeof ZERO; metadata: { append: boolean; files: string[] } }
  & { stdout: Buffer };
type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    append: schemaOptional(schemaBoolean({ description: 'Append instead of overwriting (`-a`).' })),
    content: schemaOptional(schemaString({ description: 'Text to write when no stdin is available.' })),
    path: PATHS_ALIAS_FIELD,
    paths: optionalStringArray('Files to write. Empty means pass through only.'),
  },
  { additionalProperties: false },
);
const teeData = async (input: Ro<InputSchemaInput>, io: Ro<IO>): Promise<Buffer> => {
  if (typeof input.content !== 'undefined') {
    return Buffer.from(input.content, 'utf8');
  }
  const stdin: AsyncIterable<Buffer> | undefined = io.stdin;
  assert(typeof stdin !== 'undefined');
  return await collect(stdin);
};
const resolveTargets = async (ctx: Ctx, paths: readonly string[]): Promise<OutputTarget[]> => {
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
    targets.map(({ target }: Ro<OutputTarget>): { boundary: string; target: ResolvedTarget } => {
      const boundary: string = outputBoundary(target.full);
      return { boundary, target };
    }),
  );
  return targets;
};
const writeTargets = async (
  ctx: Ctx,
  targets: Ro<OutputTarget[]>,
  data: Buf,
  options: Ro<{ append: boolean }>,
): Promise<void> => {
  await eachSequential(targets, async (target): Promise<void> => {
    await writeOutput(target.target.full, data, {
      ...{ append: options.append, mode: OCTAL_666 },
      ...{ signal: ctx.signal },
    });
  });
};
export const teeTool: ToolSpec<InputSchemaInput> = mutatingFilterTool<InputSchemaInput>(
  'tee',
  'Copy stdin to one or more files and stdout with Linux `tee` semantics (`-a`). Use `content` when '
  + 'calling it outside a pipe.',
  [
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
      return { ...{ exitCode: ZERO, metadata: { append: input.append ?? false, files: paths } }, ...{ stdout: data } };
    },
  ],
);
