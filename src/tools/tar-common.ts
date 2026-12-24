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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJhcmNoaXZlIiwibW9kZSJd
  LCJwcm9wZXJ0aWVzIjp7ImFyY2hpdmUiOnsiZGVzY3JpcHRpb24iOiJBcmNoaXZlIHBhdGggKGAtZmApLiIsIm1pbkxlbmd0aCI6
  MSwidHlwZSI6InN0cmluZyJ9LCJkaXJlY3RvcnkiOnsiZGVzY3JpcHRpb24iOiJXb3JraW5nIGRpcmVjdG9yeSAoYC1DYCkuIiwi
  dHlwZSI6InN0cmluZyJ9LCJleGNsdWRlIjp7ImRlc2NyaXB0aW9uIjoiRXhjbHVkZSBnbG9icy4iLCJ0eXBlIjoiYXJyYXkiLCJp
  dGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX0sImd6aXAiOnsiZGVzY3JpcHRpb24iOiJVc2UgZ3ppcCBjb21w
  cmVzc2lvbiAoYC16YCkuIEluZmVycmVkIGZyb20gLmd6Ly50Z3ouIiwidHlwZSI6ImJvb2xlYW4ifSwiaW5wdXQiOnsiZGVzY3Jp
  cHRpb24iOiJUZXh0IGRhdGEgdG8gYXJjaGl2ZSB3aGVuIHBhdGhzIGFyZSBvbWl0dGVkLiIsInR5cGUiOiJzdHJpbmcifSwibWVt
  YmVyIjp7ImRlc2NyaXB0aW9uIjoiQXJjaGl2ZSBtZW1iZXIgbmFtZSBmb3Igc3RyZWFtIGlucHV0LiIsInR5cGUiOiJzdHJpbmci
  fSwibW9kZSI6eyJkZXNjcmlwdGlvbiI6IlRhciBvcGVyYXRpb24gKGAtY2AsIGAteGAsIGAtdGApLiIsImFueU9mIjpbeyJjb25z
  dCI6ImNyZWF0ZSIsInR5cGUiOiJzdHJpbmcifSx7ImNvbnN0IjoibGlzdCIsInR5cGUiOiJzdHJpbmcifSx7ImNvbnN0IjoiZXh0
  cmFjdCIsInR5cGUiOiJzdHJpbmcifV19LCJwYXRocyI6eyJkZXNjcmlwdGlvbiI6Ik1lbWJlcnMgdG8gY3JlYXRlLCBvciBwYXRo
  cyB0byBsaXN0L2V4dHJhY3QuIiwidHlwZSI6ImFycmF5IiwiaXRlbXMiOnsibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19
  LCJzdHJpcENvbXBvbmVudHMiOnsiZGVzY3JpcHRpb24iOiJTdHJpcCBsZWFkaW5nIHBhdGggY29tcG9uZW50cyAoYC0tc3RyaXAt
  Y29tcG9uZW50c2ApLiIsIm1pbmltdW0iOjAsInR5cGUiOiJpbnRlZ2VyIn0sInZlcmJvc2UiOnsiZGVzY3JpcHRpb24iOiJMaXN0
  IHByb2Nlc3NlZCBtZW1iZXJzIChgLXZgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9fX0=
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
