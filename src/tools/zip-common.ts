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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJhcmNoaXZlIl0sInByb3Bl
  cnRpZXMiOnsiYXJjaGl2ZSI6eyJkZXNjcmlwdGlvbiI6IlpJUCBhcmNoaXZlIHRvIGNyZWF0ZS4iLCJtaW5MZW5ndGgiOjEsInR5
  cGUiOiJzdHJpbmcifSwiaW5wdXQiOnsiZGVzY3JpcHRpb24iOiJUZXh0IGRhdGEgdG8gYXJjaGl2ZSB3aGVuIHBhdGhzIGFyZSBv
  bWl0dGVkLiIsInR5cGUiOiJzdHJpbmcifSwibGV2ZWwiOnsiZGVzY3JpcHRpb24iOiJDb21wcmVzc2lvbiBsZXZlbC4iLCJtYXhp
  bXVtIjo5LCJtaW5pbXVtIjowLCJ0eXBlIjoiaW50ZWdlciJ9LCJtZW1iZXIiOnsiZGVzY3JpcHRpb24iOiJBcmNoaXZlIG1lbWJl
  ciBuYW1lIGZvciBzdHJlYW0gaW5wdXQuIiwidHlwZSI6InN0cmluZyJ9LCJwYXRocyI6eyJtaW5JdGVtcyI6MSwidHlwZSI6ImFy
  cmF5IiwiaXRlbXMiOnsibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19fX0=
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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJhcmNoaXZlIl0sInByb3Bl
  cnRpZXMiOnsiYXJjaGl2ZSI6eyJkZXNjcmlwdGlvbiI6IlpJUCBhcmNoaXZlIHRvIHJlYWQuIiwibWluTGVuZ3RoIjoxLCJ0eXBl
  Ijoic3RyaW5nIn0sImRpcmVjdG9yeSI6eyJkZXNjcmlwdGlvbiI6IkRlc3RpbmF0aW9uIGRpcmVjdG9yeSAoYC1kYCkuIiwidHlw
  ZSI6InN0cmluZyJ9LCJtb2RlIjp7ImRlc2NyaXB0aW9uIjoiT3BlcmF0aW9uLiBEZWZhdWx0OiBleHRyYWN0LiIsImFueU9mIjpb
  eyJjb25zdCI6ImV4dHJhY3QiLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6Imxpc3QiLCJ0eXBlIjoic3RyaW5nIn1dfSwibm9P
  dmVyd3JpdGUiOnsiZGVzY3JpcHRpb24iOiJOZXZlciBvdmVyd3JpdGUgKGAtbmApLiIsInR5cGUiOiJib29sZWFuIn0sIm92ZXJ3
  cml0ZSI6eyJkZXNjcmlwdGlvbiI6Ik92ZXJ3cml0ZSBleGlzdGluZyBmaWxlcyAoYC1vYCkuIiwidHlwZSI6ImJvb2xlYW4ifX19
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
