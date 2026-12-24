import type * as tar from 'tar-stream';
import {
  gunzip as gunzipBuffer,
  gzip as gzipBuffer,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import { resolveArchiveInput, type SourceMember } from '../core/archive-util.js';
import type { Ctx } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { outputBoundary } from '../core/safe-output.js';
import picomatch from 'picomatch';
import { promisify } from 'node:util';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
export const gzipAsync: (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>
  = promisify(gzipBuffer);
export const gunzipAsync: (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>
  = promisify(gunzipBuffer);
type InputSchemaSpec = `
archive:s
directory:s?
exclude:s[]?
gzip:b?
input:s?
member:s?
mode:l(create|list|extract)
paths:s[]?
stripComponents:i?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["archive","mode"],\
"properties":{"archive":{"description":"Archive path (\`-f\`).","minLength":1,"type":"string"},\
"directory":{"description":"Working directory (\`-C\`).","type":"string"},\
"exclude":{"description":"Exclude globs.","type":"array","items":{"minLength":1,"type":"string"}},\
"gzip":{"description":"Use gzip compression (\`-z\`). Inferred from .gz/.tgz.","type":"boolean"},\
"input":{"description":"Text data to archive when paths are omitted.","type":"string"},\
"member":{"description":"Archive member name for stream input.","type":"string"},\
"mode":{"description":"Tar operation (\`-c\`, \`-x\`, \`-t\`).","anyOf":[{"const":"create",\
"type":"string"},{"const":"list","type":"string"},{"const":"extract","type":"string"}]},\
"paths":{"description":"Members to create, or paths to list/extract.","type":"array",\
"items":{"minLength":1,"type":"string"}},"stripComponents":{"description":"Strip leading path components \
(\`--strip-components\`).","minimum":0,"type":"integer"},"verbose":{"description":"List processed members \
(\`-v\`).","type":"boolean"}}}
`);
export type Member = SourceMember;
export type Input = InputSchemaInput;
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
    mk(ctx, /mlr/u),
    mk(input.mode, /moz/u),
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
