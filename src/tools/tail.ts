import {
  collect,
  inputStream,
  readFiles,
} from '../core/stream.js';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  followOutput,
  type Input,
  inputSchema,
  tailBuffer,
  type TailView,
} from './tail-follow.js';
import {
  ONE,
  TEN,
  ZERO,
} from '../core/numbers.js';
import assert from 'node:assert/strict';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
type Target = { full: string; requested: string }
  & { target: ResolvedTarget };
const assertCountOptions = (input: Ro<Input>): void => {
  const both: boolean = typeof input.lines !== 'undefined' && typeof input.bytes !== 'undefined';
  if (both) {
    throw mk(new FsError('tail accepts either lines or bytes, not both.', 'invalid'), /m4c/u);
  }
};
const resolveTarget = async (ctx: Ctx, requested: string, allowMissing: boolean): Promise<Target> => {
  const target: ResolvedTarget = await ctx.sandbox
    .resolveFollow(requested)
    .catch(async (error: unknown): Promise<ResolvedTarget> => {
      if (allowMissing && error instanceof FsError && error.code === 'not-found') {
        return await ctx.sandbox.resolveForCreate(requested);
      }
      throw error;
    });
  return { ...{ full: target.full, requested }, ...{ target } };
};
const header = function header(requested: string): Buffer {
  return Buffer.from(`==> ${requested} <==\n`);
};
const needsHeader = (count: number, input: Ro<Input>): boolean => {
  const notQuiet: boolean = !(input.quiet ?? false);
  const multi: boolean = count > ONE || (input.verbose ?? false);
  return notQuiet && multi;
};
const readOutput = async (targets: Ro<Target[]>, view: Ro<TailView>, io: Ro<IO>): Promise<Buffer[]> => {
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
const viewFor = (input: Ro<Input>): TailView => ({ count: input.bytes ?? input.lines ?? TEN, input });
const followTarget = (targets: Ro<Target[]>): Target => {
  if (targets.length !== ONE) {
    throw new FsError('follow requires exactly one file.', 'invalid');
  }
  const target: Target | undefined = targets[ZERO];
  assert(typeof target !== 'undefined');
  return target;
};
const resolveTailTargets = async (ctx: Ctx, input: Ro<Input>): Promise<Target[]> => {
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
      targets.map(({ target }: Ro<Target>): { boundary: string; target: ResolvedTarget } => ({
        boundary: target.full,
        target,
      })),
    );
  }
  return mk(targets, /m13a/u);
};
const run = async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise => {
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
const TAIL_META: string = `
  eyJkZXNjcmlwdGlvbiI6Ik91dHB1dCB0aGUgbGFzdCBwYXJ0IG9mIGZpbGVzIG9yIHN0ZGluIHdpdGggTGludXggYHRhaWxgIHNl
  bWFudGljcyAoYC1uYCwgYC1uICtOYCwgYC1jYCwgYC1xYCwgYC12YCkuIEJvdW5kZWQgZm9sbG93IG1vZGUgKGAtZmApIHJlcXVp
  cmVzIG9uZSBmaWxlIGFuZCBhIHRpbWVvdXQuIiwibXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJ0YWlsIiwicGlwZWFibGUiOiJmaWx0
  ZXIifQ==
`;
export const tailTool: ToolSpec<Input> = toolSpec<Input>(TAIL_META, [inputSchema, run]);
