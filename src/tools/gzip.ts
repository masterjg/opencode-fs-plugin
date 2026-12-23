import { fromErrno, FsError } from '../core/errors.js';
import {
  gunzip as gunzipBuffer,
  gzip as gzipBuffer,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import type {
  IO,
  RunContext,
  ToolResult,
  ToolSpec,
} from '../core/types.js';
import {
  NINE,
  ONE,
  SIX,
  ZERO,
} from '../core/numbers.js';
import type {
  Static,
  TArray,
  TBoolean,
  TInteger,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import { boolField } from '../core/text-tool.js';
import type { DeepReadonly } from '../core/readonly.js';
import { promisify } from 'node:util';
import { runTransform } from './gzip-run.js';
import { typebox } from '../core/typebox.js';
type Zipper = (buffer: DeepReadonly<InputType>, options?: DeepReadonly<ZlibOptions>) => Promise<Buffer>;
const gzipAsync: Zipper = promisify(gzipBuffer);
const gunzipAsync: Zipper = promisify(gunzipBuffer);
const keepField: TOptional<TBoolean> = boolField('Keep the input file (`-k`).');
const forceField: TOptional<TBoolean> = boolField('Overwrite existing output (`-f`).');

/**
 * Builds the shared path list field for one direction.
 *
 * @param verb - Operation verb used in the description.
 * @returns The optional path array field.
 */
const pathsField = (verb: string): TOptional<TArray<TString>> => typebox.optional(
  typebox.array(typebox.string({ minLength: ONE }), { description: `Files to ${verb}. Omit to read stdin.` }),
);

/**
 * Builds the shared stdout field for one direction.
 *
 * @param verb - Operation verb used in the description.
 * @returns The optional boolean field.
 */
const stdoutField = (verb: string): TOptional<TBoolean> => typebox.optional(
  typebox.boolean({ description: `Write ${verb} data to stdout (\`-c\`).` }),
);
const gzipSchema: TObject<{
  force: TOptional<TBoolean>;
  keep: TOptional<TBoolean>;
  level: TOptional<TInteger>;
  paths: TOptional<TArray<TString>>;
  stdout: TOptional<TBoolean>;
}> = typebox.object(
  {
    force: forceField,
    keep: keepField,
    level: typebox.optional(
      typebox.integer({
        description: 'Compression level (`-1`..`-9`).',
        maximum: NINE,
        minimum: ZERO,
      }),
    ),
    paths: pathsField('compress'),
    stdout: stdoutField('compressed'),
  },
  { additionalProperties: false },
);
const gunzipSchema: TObject<{
  force: TOptional<TBoolean>;
  keep: TOptional<TBoolean>;
  paths: TOptional<TArray<TString>>;
  stdout: TOptional<TBoolean>;
  suffix: TOptional<TString>;
}> = typebox.object(
  {
    force: forceField,
    keep: keepField,
    paths: pathsField('decompress'),
    stdout: stdoutField('decompressed'),
    suffix: typebox.optional(typebox.string({ description: 'Input suffix. Default: .gz.' })),
  },
  { additionalProperties: false },
);
type GzipInput = Static<typeof gzipSchema>;
type GunzipInput = Static<typeof gunzipSchema>;
export const gzipTool: ToolSpec<GzipInput> = {
  description: [
    'Compress files or stdin with gzip semantics (`-k`, `-f`, `-c`, `-1`..`-9`). File mode writes',
    '`<name>.gz` and removes the source unless keep is true.',
  ].join(' '),
  mutates: true,
  name: 'gzip',
  pipeable: 'filter',
  run: async (
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<GzipInput>,
    io: DeepReadonly<IO>,
  ): Promise<ToolResult> => await runTransform(ctx, {
    input,
    io,
    mode: {
      destination: (requested: string): string => `${requested}.gz`,
      transform: async (data: DeepReadonly<Buffer>): Promise<Buffer> => await gzipAsync(
        data,
        { level: input.level ?? SIX },
      ),
    },
  }),
  schema: gzipSchema,
};
export const gunzipTool: ToolSpec<GunzipInput> = {
  description: [
    'Decompress gzip files or stdin (`-k`, `-f`, `-c`, suffix). File mode strips the suffix and',
    'removes the source unless keep is true.',
  ].join(' '),
  mutates: true,
  name: 'gunzip',
  pipeable: 'filter',
  run: async (
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<GunzipInput>,
    io: DeepReadonly<IO>,
  ): Promise<ToolResult> => {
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
        transform: async (data: DeepReadonly<Buffer>): Promise<Buffer> => await gunzipAsync(data).catch(
          (error: unknown): never => {
            throw fromErrno(error);
          },
        ),
      },
    });
  },
  schema: gunzipSchema,
};
