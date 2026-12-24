import type * as yauzl from 'yauzl';
import {
  NINE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import type { planArchiveTarget, SourceMember } from '../core/archive-util.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaLiteral,
  schemaObject,
  schemaOptional,
  schemaString,
  schemaUnion,
} from '../core/schema-builder.js';
import { collect } from '../core/stream.js';
import type { Ctx } from '../core/types.js';
import { outputBoundary } from '../core/safe-output.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';
import type { ZipFile as ZipWriter } from 'yazl';

export type ZipInput = Static<typeof zipSchema>;
export const zipSchema = schemaObject(
  {
    archive: schemaString({ description: 'ZIP archive to create.', minLength: ONE }),
    input: schemaOptional(schemaString({ description: 'Text data to archive when paths are omitted.' })),
    level: schemaOptional(
      schemaInteger(
        {
          description: 'Compression level.',
          maximum: NINE,
          minimum: ZERO,
        },
      ),
    ),
    member: schemaOptional(schemaString({ description: 'Archive member name for stream input.' })),
    paths: schemaOptional(schemaArray(schemaString({ minLength: ONE }), { minItems: ONE })),
  },
  { additionalProperties: false },
);
export type UnzipInput = Static<typeof unzipSchema>;
export const unzipSchema = schemaObject(
  {
    archive: schemaString({ description: 'ZIP archive to read.', minLength: ONE }),
    directory: schemaOptional(schemaString({ description: 'Destination directory (`-d`).' })),
    mode: schemaOptional(
      schemaUnion(
        [schemaLiteral('extract'), schemaLiteral('list')],
        { description: 'Operation. Default: extract.' },
      ),
    ),
    noOverwrite: schemaOptional(schemaBoolean({ description: 'Never overwrite (`-n`).' })),
    overwrite: schemaOptional(schemaBoolean({ description: 'Overwrite existing files (`-o`).' })),
  },
  { additionalProperties: false },
);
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
