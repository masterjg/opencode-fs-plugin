import type * as tar from 'tar-stream';
import {
  archiveMode,
  optionalStringArray,
  VERBOSE_MEMBERS_FIELD,
} from '../core/schema-fields.js';
import {
  gunzip as gunzipBuffer,
  gzip as gzipBuffer,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import { ONE, ZERO } from '../core/numbers.js';
import { resolveArchiveInput, type SourceMember } from '../core/archive-util.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import type { Ctx } from '../core/types.js';
import { NO_VALUE } from '../core/absent.js';
import { outputBoundary } from '../core/safe-output.js';
import picomatch from 'picomatch';
import { promisify } from 'node:util';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

export const gzipAsync: (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>
  = promisify(gzipBuffer);
export const gunzipAsync: (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>
  = promisify(gunzipBuffer);
export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    archive: schemaString({ description: 'Archive path (`-f`).', minLength: ONE }),
    directory: schemaOptional(schemaString({ description: 'Working directory (`-C`).' })),
    exclude: schemaOptional(schemaArray(schemaString({ minLength: ONE }), { description: 'Exclude globs.' })),
    gzip: schemaOptional(
      schemaBoolean({ description: 'Use gzip compression (`-z`). Inferred from .gz/.tgz.' }),
    ),
    input: schemaOptional(schemaString({ description: 'Text data to archive when paths are omitted.' })),
    member: schemaOptional(schemaString({ description: 'Archive member name for stream input.' })),
    mode: archiveMode('Tar operation (`-c`, `-x`, `-t`).'),
    paths: optionalStringArray('Members to create, or paths to list/extract.'),
    stripComponents: schemaOptional(
      schemaInteger({ description: 'Strip leading path components (`--strip-components`).', minimum: ZERO }),
    ),
    verbose: VERBOSE_MEMBERS_FIELD,
  },
  { additionalProperties: false },
);
export type Member = SourceMember;

export type PlannedEntry = { data: Buffer; header: tar.Header }
  & { kind: 'file' | 'directory' | 'symlink'; name: string }
  & { target: ResolvedTarget };
export type ArchivePlan = { archive: ResolvedTarget; excludes: picomatch.Matcher | undefined }
  & { useGzip: boolean };
export const grantTarPath = async function grantTarPath(ctx: Ctx, target: Ro<ResolvedTarget>): Promise<void> {
  const entry = { boundary: outputBoundary(target.full), target };
  await ctx.permission.assert([entry]);
};
export const prepareArchive = async function prepareArchive(ctx: Ctx, input: Ro<Input>): Promise<ArchivePlan> {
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
  return { ...{ archive, excludes }, ...{ useGzip } };
};
