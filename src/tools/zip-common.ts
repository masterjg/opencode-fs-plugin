import type * as yauzl from 'yauzl';
import {
  archivePathField,
  archiveTextField,
  closedObject,
  type planArchiveTarget,
  type SourceMember,
} from '../core/archive-util.js';
import {
  NINE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import { collect } from '../core/stream.js';
import type { DeepReadonly } from '../core/readonly.js';
import { outputBoundary } from '../core/safe-output.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';
import type { ZipFile as ZipWriter } from 'yazl';
export type ZipInput = Static<typeof zipSchema>;
export type UnzipInput = Static<typeof unzipSchema>;
const zipName = typebox.string({ minLength: ONE });
const zipPaths = typebox.array(zipName, { minItems: ONE });
export const zipSchema = closedObject({
  archive: archivePathField('ZIP archive to create.'),
  input: archiveTextField('Text data to archive when paths are omitted.'),
  level: typebox.optional(
    typebox.integer({
      description: 'Compression level.',
      maximum: NINE,
      minimum: ZERO,
    }),
  ),
  member: archiveTextField('Archive member name for stream input.'),
  paths: typebox.optional(zipPaths),
});
export const unzipSchema = closedObject({
  archive: archivePathField('ZIP archive to read.'),
  directory: archiveTextField('Destination directory (`-d`).'),
  mode: typebox.optional(
    typebox.union([typebox.literal('extract'), typebox.literal('list')], {
      description: 'Operation. Default: extract.',
    }),
  ),
  noOverwrite: typebox.optional(typebox.boolean({ description: 'Never overwrite (`-n`).' })),
  overwrite: typebox.optional(typebox.boolean({ description: 'Overwrite existing files (`-o`).' })),
});
export type ArchiveTarget = Awaited<ReturnType<typeof planArchiveTarget>>;
export type EntryKind = 'file' | 'directory' | 'symlink';
export type Member = SourceMember;
export interface PlannedZipEntry {
  readonly entry: DeepReadonly<yauzl.Entry>;
  readonly kind: EntryKind;
  readonly linkname: string | undefined;
  readonly mode: number;
  readonly name: string;
  readonly target: ArchiveTarget;
}

/**
 * Grants access to one resolved ZIP path.
 *
 * @param ctx - Run context. @param target - Resolved path. @returns The permission assertion.
 */
export const grantZipPath = async (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
): Promise<void> => await ctx.permission.assert([{ boundary: outputBoundary(target.full), target }]);

/**
 * Finalizes a ZIP writer and collects its encoded bytes.
 *
 * @param writer - ZIP writer. @returns Archive bytes. @remarks The writer is finalized by this call.
 */
export const finishZip = async function finishZip(writer: DeepReadonly<ZipWriter>): Promise<Buffer> {
  writer.end();
  return await collect(writer.outputStream);
};
