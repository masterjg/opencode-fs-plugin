import {
  archivePathField,
  archiveResult,
  archiveTextField,
  closedObject,
  readArchiveFile,
  resolveArchiveInput,
  selectNamed,
  writeArchiveOutput,
} from '../core/archive-util.js';
import {
  createMembers,
  extractMembers,
  grantArTarget,
  listMembers,
  type Member,
} from './ar-ops.js';
import { decode, encode } from './ar-format.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { archiveModeField } from '../core/schema-fields.js';
import type { DeepReadonly } from '../core/readonly.js';
import { ONE } from '../core/numbers.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Static } from '@sinclair/typebox';
import { throwIfAborted } from '../core/safe-output.js';
import { typebox } from '../core/typebox.js';

const arCleanup = {
  members: typebox.optional(typebox.array(typebox.string({ minLength: ONE }), { description: 'Only these members.' })),
  mode: archiveModeField('Operation.'),
};
const arSchema = closedObject({
  ...arCleanup,
  archive: archivePathField('Archive path.'),
  directory: archiveTextField('Extraction directory. Default: current.'),
  paths: typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), { description: 'Files to archive (create).' }),
  ),
});
type ArInput = Static<typeof arSchema>;

/**
 * Creates an archive from requested source paths.
 *
 * @param ctx - Run context.
 * @param input - Validated ar input.
 * @param archive - Resolved archive target.
 * @returns The creation result.
 */
const createArchive = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<ArInput>,
  archive: DeepReadonly<ResolvedTarget>,
): Promise<ToolResult> => {
  const members: Member[] = await createMembers(ctx, input.paths);
  throwIfAborted(ctx.signal);
  await writeArchiveOutput(
    ctx,
    archive.full,
    encode(members),
  );
  return archiveResult(
    input.archive,
    members.map((member: DeepReadonly<Member>): string => member.name),
  );
};

/**
 * Executes one ar request after resolving the archive path.
 *
 * @param ctx - Run context.
 * @param input - Validated ar input.
 * @returns The tool result.
 */
const runAr = async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<ArInput>): Promise<ToolResult> => {
  const archive: ResolvedTarget = await resolveArchiveInput(
    ctx,
    input.mode,
    input.archive,
  );
  await grantArTarget(ctx, archive);
  if (input.mode === 'create') {
    return await createArchive(
      ctx,
      input,
      archive,
    );
  }
  const stored: Member[] = decode(await readArchiveFile(archive.full));
  const chosen: Member[] = selectNamed(stored, input.members);
  if (input.mode === 'list') {
    return listMembers(chosen);
  }
  await extractMembers(
    ctx,
    chosen,
    input.directory,
  );
  return textResult('', { extracted: chosen.length });
};
export const arTool: ToolSpec<ArInput> = Object.freeze({
  description: 'Create, list, or extract Unix `ar` archives (GNU short names, mode and mtime preserved on create).',
  mutates: true,
  name: 'ar',
  pipeable: false,
  run: runAr,
  schema: arSchema,
});
