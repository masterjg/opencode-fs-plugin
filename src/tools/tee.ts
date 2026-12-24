import type { Buf, Ro } from '../core/readonly.js';
import type {
  Ctx,
  IO,
  ToolSpec,
} from '../core/types.js';
import {
  outputBoundary,
  resolveOutputTarget,
  writeOutput,
} from '../core/safe-output.js';
import assert from 'node:assert/strict';
import { collect } from '../core/stream.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mapLimit } from '../core/parallel.js';
import { mk } from '../core/marker.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import { pathsFrom } from '../core/aliases.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
interface OutputTarget {
  readonly requested: string;
  readonly target: ResolvedTarget;
}
type TeeResult = { exitCode: typeof ZERO; metadata: { append: boolean; files: string[] } }
  & { stdout: Buffer };
type InputSchemaSpec = `
append:b?
content:s?
path:s?
paths:s[]?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"append":{"description":"Append instead of \
overwriting (\`-a\`).","type":"boolean"},"content":{"description":"Text to write when no stdin is \
available.","type":"string"},"path":{"minLength":1,"description":"Alias for a single element of \
\`paths\`.","type":"string"},"paths":{"description":"Files to write. Empty means pass through only.",\
"type":"array","items":{"minLength":1,"type":"string"}}}}
`);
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
    mk(paths, /m167/u),
    ctx.concurrency,
    resolveOne,
    ctx.signal,
  );
  await ctx.permission.assert(
    targets.map(({ target }: Ro<OutputTarget>): Extract<{ boundary: string; target: ResolvedTarget }, unknown> => {
      const boundary: string = outputBoundary(target.full);
      return { boundary, target };
    }),
  );
  return mk(targets, /m14y/u);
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
const TEE_META: string = `
{"description":"Copy stdin to one or more files and stdout with Linux \`tee\` semantics (\`-a\`). Use \
\`content\` when calling it outside a pipe.","mutates":true,"name":"tee","pipeable":"filter"}
`;
export const teeTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(TEE_META, [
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
]);
