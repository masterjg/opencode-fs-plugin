import type * as tar from 'tar-stream';
import {
  archiveListField,
  archivePathField,
  archiveTextField,
  archiveVerboseField,
  closedObject,
  resolveArchiveInput,
  type SourceMember,
} from '../core/archive-util.js';
import {
  gunzip as gunzipBuffer,
  gzip as gzipBuffer,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import { ONE, ZERO } from '../core/numbers.js';
import { archiveModeField } from '../core/schema-fields.js';
import type { DeepReadonly } from '../core/readonly.js';
import { NO_VALUE } from '../core/absent.js';
import { outputBoundary } from '../core/safe-output.js';
import picomatch from 'picomatch';
import { promisify } from 'node:util';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';
export const gzipAsync: (buffer: DeepReadonly<InputType>, options?: DeepReadonly<ZlibOptions>) => Promise<Buffer>
  = promisify(gzipBuffer);
export const gunzipAsync: (buffer: DeepReadonly<InputType>, options?: DeepReadonly<ZlibOptions>) => Promise<Buffer>
  = promisify(gunzipBuffer);
const tarExcludes = typebox.array(typebox.string({ minLength: ONE }), { description: 'Exclude globs.' });
export const inputSchema = closedObject({
  archive: archivePathField('Archive path (`-f`).'),
  directory: archiveTextField('Working directory (`-C`).'),
  exclude: typebox.optional(tarExcludes),
  gzip: typebox.optional(typebox.boolean({ description: 'Use gzip compression (`-z`). Inferred from .gz/.tgz.' })),
  input: typebox.optional(typebox.string({ description: 'Text data to archive when paths are omitted.' })),
  member: typebox.optional(typebox.string({ description: 'Archive member name for stream input.' })),
  mode: archiveModeField('Tar operation (`-c`, `-x`, `-t`).'),
  paths: archiveListField('Members to create, or paths to list/extract.'),
  stripComponents: typebox.optional(
    typebox.integer({ description: 'Strip leading path components (`--strip-components`).', minimum: ZERO }),
  ),
  verbose: archiveVerboseField('List processed members (`-v`).'),
});
export type Member = SourceMember;
export type Input = Static<typeof inputSchema>;
export interface PlannedEntry {
  data: Buffer;
  header: tar.Header;
  kind: 'file' | 'directory' | 'symlink';
  name: string;
  target: ResolvedTarget;
}
export interface ArchivePlan {
  archive: ResolvedTarget;
  excludes: picomatch.Matcher | undefined;
  useGzip: boolean;
}

/**
 * Grants access to one resolved tar path.
 *
 * @param ctx - Run context.
 * @param target - Resolved path.
 * @returns Nothing.
 */
export const grantTarPath = async function grantTarPath(
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
): Promise<void> {
  const entry = { boundary: outputBoundary(target.full), target };
  await ctx.permission.assert([entry]);
};

/**
 * Resolves the archive target and compression settings for a request.
 *
 * @param ctx - Run context.
 * @param input - Validated tar input.
 * @returns The archive plan.
 */
export const prepareArchive = async function prepareArchive(
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
): Promise<ArchivePlan> {
  const archive: ResolvedTarget = await resolveArchiveInput(
    ctx,
    input.mode,
    input.archive,
  );
  const useGzip: boolean = input.gzip ?? (/\.(?:tgz|tar\.gz)$/iu).test(input.archive);
  const excludes: picomatch.Matcher | undefined
    = typeof input.exclude === 'undefined' ? NO_VALUE : picomatch([...input.exclude], { basename: true, dot: true });
  if (input.mode !== 'create') {
    await grantTarPath(ctx, archive);
  }
  return {
    archive,
    excludes,
    useGzip,
  };
};
