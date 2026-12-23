import { createFromPaths, createFromStream } from './zip-create.js';
import type {
  IO,
  RunContext,
  ToolResult,
  ToolSpec,
} from '../core/types.js';
import {
  type UnzipInput,
  unzipSchema,
  type ZipInput,
  zipSchema,
} from './zip-common.js';
import type { DeepReadonly } from '../core/readonly.js';
import { defineArchiveTool } from '../core/archive-util.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { resolveOutputTarget } from '../core/safe-output.js';
import { runUnzip } from './zip-extract.js';
import { ZERO } from '../core/numbers.js';

/**
 * Executes one zip create request.
 *
 * @param ctx - Run context. @param input - Validated zip input. @param io - Tool IO for stream input.
 * @returns The tool result.
 */
const runZip = async function runZip(
  ...[
    ctx,
    input,
    io,
  ]: DeepReadonly<[
    RunContext,
    ZipInput,
    IO,
  ]>
): Promise<ToolResult> {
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
  return await createFromStream({
    archive,
    ctx,
    input,
    io,
  });
};
export const zipTool: ToolSpec<ZipInput> = defineArchiveTool(
  'sink',
  'zip',
  'Create ZIP archives with common `zip` semantics (`-r` is implicit, compression level 0-9). '
  + 'Accepts `input`/`member` stream data and can consume pipe stdin.',
  zipSchema,
  runZip,
  true,
);
const unzipSpec: ToolSpec<UnzipInput> = {
  description: 'List or extract ZIP archives with common `unzip` semantics (`-l`, `-d`, `-o`, `-n`).',
  mutates: true,
  name: 'unzip',
  pipeable: false,
  run: runUnzip,
  schema: unzipSchema,
};
export { unzipSpec as unzipTool };
