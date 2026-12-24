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
import { decodeSchema } from '../core/json-schema.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { throwIfAborted } from '../core/safe-output.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type ArSchemaSpec = `
members:s[]?
mode:l(create|list|extract)
archive:s
directory:s?
paths:s[]?
`;
type ArSchemaInput = SchemaInput<ArSchemaSpec>;
const arSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["mode","archive"],\
"properties":{"members":{"description":"Only these members.","type":"array","items":{"minLength":1,\
"type":"string"}},"mode":{"description":"Operation.","anyOf":[{"const":"create","type":"string"},\
{"const":"list","type":"string"},{"const":"extract","type":"string"}]},"archive":{"description":"Archive \
path.","minLength":1,"type":"string"},"directory":{"description":"Extraction directory. Default: \
current.","type":"string"},"paths":{"description":"Files to archive (create).","type":"array",\
"items":{"minLength":1,"type":"string"}}}}
`);
type ArInput = ArSchemaInput;
const createArchive = async (ctx: Ctx, input: Ro<ArInput>, archive: Ro<ResolvedTarget>): ToolPromise => {
  const members: Member[] = mk(await createMembers(ctx, input.paths), /mlg/u);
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
    mk(input.mode, /m44/u),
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
const AR_META: string = `
{"description":"Create, list, or extract Unix \`ar\` archives (GNU short names, mode and mtime preserved \
on create).","mutates":true,"name":"ar","pipeable":false}
`;
export const arTool: ToolSpec<ArInput> = toolSpec<ArInput>(AR_META, [arSchema, runAr]);
