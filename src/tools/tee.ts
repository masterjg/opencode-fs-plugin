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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImFwcGVuZCI6eyJkZXNj
  cmlwdGlvbiI6IkFwcGVuZCBpbnN0ZWFkIG9mIG92ZXJ3cml0aW5nIChgLWFgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJjb250ZW50
  Ijp7ImRlc2NyaXB0aW9uIjoiVGV4dCB0byB3cml0ZSB3aGVuIG5vIHN0ZGluIGlzIGF2YWlsYWJsZS4iLCJ0eXBlIjoic3RyaW5n
  In0sInBhdGgiOnsibWluTGVuZ3RoIjoxLCJkZXNjcmlwdGlvbiI6IkFsaWFzIGZvciBhIHNpbmdsZSBlbGVtZW50IG9mIGBwYXRo
  c2AuIiwidHlwZSI6InN0cmluZyJ9LCJwYXRocyI6eyJkZXNjcmlwdGlvbiI6IkZpbGVzIHRvIHdyaXRlLiBFbXB0eSBtZWFucyBw
  YXNzIHRocm91Z2ggb25seS4iLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX19
  fQ==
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
  eyJkZXNjcmlwdGlvbiI6IkNvcHkgc3RkaW4gdG8gb25lIG9yIG1vcmUgZmlsZXMgYW5kIHN0ZG91dCB3aXRoIExpbnV4IGB0ZWVg
  IHNlbWFudGljcyAoYC1hYCkuIFVzZSBgY29udGVudGAgd2hlbiBjYWxsaW5nIGl0IG91dHNpZGUgYSBwaXBlLiIsIm11dGF0ZXMi
  OnRydWUsIm5hbWUiOiJ0ZWUiLCJwaXBlYWJsZSI6ImZpbHRlciJ9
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
