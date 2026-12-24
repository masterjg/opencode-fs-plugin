import type { Buf, Ro } from '../core/readonly.js';
import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import { fromErrno, FsError } from '../core/errors.js';
import {
  gunzip as gunzipBuffer,
  gzip as gzipBuffer,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import { SIX, ZERO } from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import { promisify } from 'node:util';
import { runTransform } from './gzip-run.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Zipper = (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>;
const gzipAsync: Zipper = promisify(gzipBuffer);
const gunzipAsync: Zipper = promisify(gunzipBuffer);
type GzipSchemaSpec = `
force:b?
keep:b?
level:i?
paths:s[]?
stdout:b?
`;
type GzipSchemaInput = SchemaInput<GzipSchemaSpec>;
const gzipSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImZvcmNlIjp7ImRlc2Ny
  aXB0aW9uIjoiT3ZlcndyaXRlIGV4aXN0aW5nIG91dHB1dCAoYC1mYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwia2VlcCI6eyJkZXNj
  cmlwdGlvbiI6IktlZXAgdGhlIGlucHV0IGZpbGUgKGAta2ApLiIsInR5cGUiOiJib29sZWFuIn0sImxldmVsIjp7ImRlc2NyaXB0
  aW9uIjoiQ29tcHJlc3Npb24gbGV2ZWwgKGAtMWAuLmAtOWApLiIsIm1heGltdW0iOjksIm1pbmltdW0iOjAsInR5cGUiOiJpbnRl
  Z2VyIn0sInBhdGhzIjp7ImRlc2NyaXB0aW9uIjoiRmlsZXMgdG8gY29tcHJlc3MuIE9taXQgdG8gcmVhZCBzdGRpbi4iLCJ0eXBl
  IjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInN0ZG91dCI6eyJkZXNjcmlwdGlvbiI6
  IldyaXRlIGNvbXByZXNzZWQgZGF0YSB0byBzdGRvdXQgKGAtY2ApLiIsInR5cGUiOiJib29sZWFuIn19fQ==
`);
type GunzipSchemaSpec = `
force:b?
keep:b?
paths:s[]?
stdout:b?
suffix:s?
`;
type GunzipSchemaInput = SchemaInput<GunzipSchemaSpec>;
const gunzipSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImZvcmNlIjp7ImRlc2Ny
  aXB0aW9uIjoiT3ZlcndyaXRlIGV4aXN0aW5nIG91dHB1dCAoYC1mYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwia2VlcCI6eyJkZXNj
  cmlwdGlvbiI6IktlZXAgdGhlIGlucHV0IGZpbGUgKGAta2ApLiIsInR5cGUiOiJib29sZWFuIn0sInBhdGhzIjp7ImRlc2NyaXB0
  aW9uIjoiRmlsZXMgdG8gZGVjb21wcmVzcy4gT21pdCB0byByZWFkIHN0ZGluLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1p
  bkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fSwic3Rkb3V0Ijp7ImRlc2NyaXB0aW9uIjoiV3JpdGUgZGVjb21wcmVzc2VkIGRh
  dGEgdG8gc3Rkb3V0IChgLWNgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJzdWZmaXgiOnsiZGVzY3JpcHRpb24iOiJJbnB1dCBzdWZm
  aXguIERlZmF1bHQ6IC5nei4iLCJ0eXBlIjoic3RyaW5nIn19fQ==
`);
type GzipInput = GzipSchemaInput;
type GunzipInput = GunzipSchemaInput;
const GZIP_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNvbXByZXNzIGZpbGVzIG9yIHN0ZGluIHdpdGggZ3ppcCBzZW1hbnRpY3MgKGAta2AsIGAtZmAsIGAt
  Y2AsIGAtMWAuLmAtOWApLiBGaWxlIG1vZGUgd3JpdGVzIGA8bmFtZT4uZ3pgIGFuZCByZW1vdmVzIHRoZSBzb3VyY2UgdW5sZXNz
  IGtlZXAgaXMgdHJ1ZS4iLCJtdXRhdGVzIjp0cnVlLCJuYW1lIjoiZ3ppcCIsInBpcGVhYmxlIjoiZmlsdGVyIn0=
`;
export const gzipTool: ToolSpec<GzipInput> = toolSpec<GzipInput>(GZIP_META, [
  gzipSchema,
  async (ctx: Ctx, input: Ro<GzipInput>, io: Ro<IO>): ToolPromise => await runTransform(ctx, {
    input,
    io,
    mode: {
      destination: (requested: string): string => `${requested}.gz`,
      transform: async (data: Buf): Promise<Buffer> => await gzipAsync(data, { level: input.level ?? SIX }),
    },
  }),
]);
const GUNZIP_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkRlY29tcHJlc3MgZ3ppcCBmaWxlcyBvciBzdGRpbiAoYC1rYCwgYC1mYCwgYC1jYCwgc3VmZml4KS4g
  RmlsZSBtb2RlIHN0cmlwcyB0aGUgc3VmZml4IGFuZCByZW1vdmVzIHRoZSBzb3VyY2UgdW5sZXNzIGtlZXAgaXMgdHJ1ZS4iLCJt
  dXRhdGVzIjp0cnVlLCJuYW1lIjoiZ3VuemlwIiwicGlwZWFibGUiOiJmaWx0ZXIifQ==
`;
export const gunzipTool: ToolSpec<GunzipInput> = toolSpec<GunzipInput>(GUNZIP_META, [
  gunzipSchema,
  async (ctx: Ctx, input: Ro<GunzipInput>, io: Ro<IO>): ToolPromise => {
    const suffix: string = input.suffix ?? '.gz';
    return await runTransform(mk(ctx, /m122/u), {
      input,
      io,
      mode: {
        destination: (requested: string): string => {
          if (!requested.endsWith(suffix)) {
            throw new FsError(`"${requested}" does not end with ${suffix}.`, 'invalid');
          }
          return requested.slice(ZERO, -suffix.length);
        },
        transform: async (data: Buf): Promise<Buffer> => await gunzipAsync(data).catch(
          (error: unknown): never => {
            throw mk(fromErrno(error), /m5/u);
          },
        ),
      },
    });
  },
]);
