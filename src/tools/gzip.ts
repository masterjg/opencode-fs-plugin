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
import {
  KEEP_INPUT_FIELD,
  optionalStringArray,
  OVERWRITE_OUTPUT_FIELD,
} from '../core/schema-fields.js';
import {
  NINE,
  ONE,
  SIX,
  ZERO,
} from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { mutatingFilterTool } from '../core/tool-spec.js';
import { promisify } from 'node:util';
import { runTransform } from './gzip-run.js';
import type { Static } from '@sinclair/typebox';

type Zipper = (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>;
const gzipAsync: Zipper = promisify(gzipBuffer);
const gunzipAsync: Zipper = promisify(gunzipBuffer);
type GzipInput = Static<typeof gzipSchema>;
const gzipSchema = schemaObject(
  {
    force: OVERWRITE_OUTPUT_FIELD,
    keep: KEEP_INPUT_FIELD,
    level: schemaOptional(
      schemaInteger(
        {
          description: 'Compression level (`-1`..`-9`).',
          maximum: NINE,
          minimum: ZERO,
        },
      ),
    ),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to compress. Omit to read stdin.' }),
    ),
    stdout: schemaOptional(schemaBoolean({ description: 'Write compressed data to stdout (`-c`).' })),
  },
  { additionalProperties: false },
);
type GunzipInput = Static<typeof gunzipSchema>;
const gunzipSchema = schemaObject(
  {
    force: OVERWRITE_OUTPUT_FIELD,
    keep: KEEP_INPUT_FIELD,
    paths: optionalStringArray('Files to decompress. Omit to read stdin.'),
    stdout: schemaOptional(schemaBoolean({ description: 'Write decompressed data to stdout (`-c`).' })),
    suffix: schemaOptional(schemaString({ description: 'Input suffix. Default: .gz.' })),
  },
  { additionalProperties: false },
);

export const gzipTool: ToolSpec<GzipInput> = mutatingFilterTool<GzipInput>(
  'gzip',
  'Compress files or stdin with gzip semantics (`-k`, `-f`, `-c`, `-1`..`-9`). File mode writes '
  + '`<name>.gz` and removes the source unless keep is true.',
  [
    gzipSchema,
    async (ctx: Ctx, input: Ro<GzipInput>, io: Ro<IO>): ToolPromise => await runTransform(ctx, {
      input,
      io,
      mode: {
        destination: (requested: string): string => `${requested}.gz`,
        transform: async (data: Buf): Promise<Buffer> => await gzipAsync(data, { level: input.level ?? SIX }),
      },
    }),
  ],
);
export const gunzipTool: ToolSpec<GunzipInput> = mutatingFilterTool<GunzipInput>(
  'gunzip',
  'Decompress gzip files or stdin (`-k`, `-f`, `-c`, suffix). File mode strips the suffix and removes '
  + 'the source unless keep is true.',
  [
    gunzipSchema,
    async (ctx: Ctx, input: Ro<GunzipInput>, io: Ro<IO>): ToolPromise => {
      const suffix: string = input.suffix ?? '.gz';
      return await runTransform(ctx, {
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
              throw fromErrno(error);
            },
          ),
        },
      });
    },
  ],
);
