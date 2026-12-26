import {
  archiveMode,
  MEMBERS_FIELD,
  optionalStringArray,
} from '../core/schema-fields.js';
import {
  archiveResult,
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
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decode, encode } from './ar-format.js';
import {
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { mutatingTool } from '../core/tool-spec.js';
import { ONE } from '../core/numbers.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';
import { throwIfAborted } from '../core/safe-output.js';

type ArInput = Static<typeof arSchema>;
const arSchema = schemaObject(
  {
    archive: schemaString({ description: 'Archive path.', minLength: ONE }),
    directory: schemaOptional(schemaString({ description: 'Extraction directory. Default: current.' })),
    members: MEMBERS_FIELD,
    mode: archiveMode('Operation.'),
    paths: optionalStringArray('Files to archive (create).'),
  },
  { additionalProperties: false },
);

const createArchive = async (ctx: Ctx, input: Ro<ArInput>, archive: Ro<ResolvedTarget>): ToolPromise => {
  const members: Member[] = await createMembers(ctx, input.paths);
  throwIfAborted(ctx.signal);
  await writeArchiveOutput(
    ctx,
    archive.full,
    encode(members),
  );
  return archiveResult(input.archive, members.map((member: Ro<Member>): string => member.name));
};
const runAr = async (ctx: Ctx, input: Ro<ArInput>): ToolPromise => {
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
export const arTool: ToolSpec<ArInput> = mutatingTool<ArInput>(
  'ar',
  'Create, list, or extract Unix `ar` archives (GNU short names, mode and mtime preserved on create).',
  [arSchema, runAr],
);
