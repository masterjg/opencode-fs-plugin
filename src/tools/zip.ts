import { createFromPaths, createFromStream } from './zip-create.js';
import type {
  IO,
  RunContext,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import { mutatingSinkTool, mutatingTool } from '../core/tool-spec.js';
import {
  type UnzipInput,
  unzipSchema,
  type ZipInput,
  zipSchema,
} from './zip-common.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { resolveOutputTarget } from '../core/safe-output.js';
import type { Ro } from '../core/readonly.js';
import { runUnzip } from './zip-extract.js';
import { ZERO } from '../core/numbers.js';

const runZip = async function runZip(...[
  ctx,
  input,
  io,
]: Ro<[
  RunContext,
  ZipInput,
  IO,
]>): ToolPromise {
  const archive: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, input.archive);
  const requestedPaths: readonly string[] = input.paths ?? [];
  if (requestedPaths.length > ZERO) {
    return await createFromPaths(
      ctx,
      input,
      requestedPaths,
      archive,
    );
  }
  return await createFromStream({ ...{ archive, ctx }, ...{ input, io } });
};
export const zipTool: ToolSpec<ZipInput> = mutatingSinkTool<ZipInput>(
  'zip',
  'Create ZIP archives with common `zip` semantics (`-r` is implicit, compression level 0-9). Accepts '
  + '`input`/`member` stream data and can consume pipe stdin.',
  [zipSchema, runZip],
);
export const unzipTool: ToolSpec<UnzipInput> = mutatingTool<UnzipInput>(
  'unzip',
  'List or extract ZIP archives with common `unzip` semantics (`-l`, `-d`, `-o`, `-n`).',
  [unzipSchema, runUnzip],
);
