import type * as yauzl from 'yauzl';
import type { planArchiveTarget, SourceMember } from '../core/archive-util.js';
import { collect } from '../core/stream.js';
import type { Ctx } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { outputBoundary } from '../core/safe-output.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
import type { ZipFile as ZipWriter } from 'yazl';
export type ZipInput = ZipSchemaInput;
export type UnzipInput = UnzipSchemaInput;
type ZipSchemaSpec = `
archive:s
input:s?
level:i?
member:s?
paths:s[]?
`;
type ZipSchemaInput = SchemaInput<ZipSchemaSpec>;
export const zipSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["archive"],\
"properties":{"archive":{"description":"ZIP archive to create.","minLength":1,"type":"string"},\
"input":{"description":"Text data to archive when paths are omitted.","type":"string"},\
"level":{"description":"Compression level.","maximum":9,"minimum":0,"type":"integer"},\
"member":{"description":"Archive member name for stream input.","type":"string"},"paths":{"minItems":1,\
"type":"array","items":{"minLength":1,"type":"string"}}}}
`);
type UnzipSchemaSpec = `
archive:s
directory:s?
mode:l(extract|list)?
noOverwrite:b?
overwrite:b?
`;
type UnzipSchemaInput = SchemaInput<UnzipSchemaSpec>;
export const unzipSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["archive"],\
"properties":{"archive":{"description":"ZIP archive to read.","minLength":1,"type":"string"},\
"directory":{"description":"Destination directory (\`-d\`).","type":"string"},\
"mode":{"description":"Operation. Default: extract.","anyOf":[{"const":"extract","type":"string"},\
{"const":"list","type":"string"}]},"noOverwrite":{"description":"Never overwrite (\`-n\`).",\
"type":"boolean"},"overwrite":{"description":"Overwrite existing files (\`-o\`).","type":"boolean"}}}
`);
export type ArchiveTarget = Awaited<ReturnType<typeof planArchiveTarget>>;
export type EntryKind = 'file' | 'directory' | 'symlink';
export type Member = SourceMember;
export type PlannedZipEntry = { readonly entry: Ro<yauzl.Entry>; readonly kind: EntryKind }
  & { readonly linkname: string | undefined; readonly mode: number }
  & { readonly name: string; readonly target: ArchiveTarget };
export const grantZipPath = async (
  ctx: Ctx,
  target: Ro<ResolvedTarget>,
): Promise<void> => await ctx.permission.assert([{ boundary: outputBoundary(target.full), target }]);
export const finishZip = async function finishZip(writer: Ro<ZipWriter>): Promise<Buffer> {
  writer.end();
  return await collect(writer.outputStream);
};
