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
{"additionalProperties":false,"type":"object","properties":{"force":{"description":"Overwrite existing \
output (\`-f\`).","type":"boolean"},"keep":{"description":"Keep the input file (\`-k\`).",\
"type":"boolean"},"level":{"description":"Compression level (\`-1\`..\`-9\`).","maximum":9,"minimum":0,\
"type":"integer"},"paths":{"description":"Files to compress. Omit to read stdin.","type":"array",\
"items":{"minLength":1,"type":"string"}},"stdout":{"description":"Write compressed data to stdout \
(\`-c\`).","type":"boolean"}}}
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
{"additionalProperties":false,"type":"object","properties":{"force":{"description":"Overwrite existing \
output (\`-f\`).","type":"boolean"},"keep":{"description":"Keep the input file (\`-k\`).",\
"type":"boolean"},"paths":{"description":"Files to decompress. Omit to read stdin.","type":"array",\
"items":{"minLength":1,"type":"string"}},"stdout":{"description":"Write decompressed data to stdout \
(\`-c\`).","type":"boolean"},"suffix":{"description":"Input suffix. Default: .gz.","type":"string"}}}
`);
type GzipInput = GzipSchemaInput;
type GunzipInput = GunzipSchemaInput;
const GZIP_META: string = `
{"description":"Compress files or stdin with gzip semantics (\`-k\`, \`-f\`, \`-c\`, \`-1\`..\`-9\`). \
File mode writes \`<name>.gz\` and removes the source unless keep is true.","mutates":true,"name":"gzip",\
"pipeable":"filter"}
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
{"description":"Decompress gzip files or stdin (\`-k\`, \`-f\`, \`-c\`, suffix). File mode strips the \
suffix and removes the source unless keep is true.","mutates":true,"name":"gunzip","pipeable":"filter"}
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
