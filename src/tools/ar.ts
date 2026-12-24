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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJtb2RlIiwiYXJjaGl2ZSJd
  LCJwcm9wZXJ0aWVzIjp7Im1lbWJlcnMiOnsiZGVzY3JpcHRpb24iOiJPbmx5IHRoZXNlIG1lbWJlcnMuIiwidHlwZSI6ImFycmF5
  IiwiaXRlbXMiOnsibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19LCJtb2RlIjp7ImRlc2NyaXB0aW9uIjoiT3BlcmF0aW9u
  LiIsImFueU9mIjpbeyJjb25zdCI6ImNyZWF0ZSIsInR5cGUiOiJzdHJpbmcifSx7ImNvbnN0IjoibGlzdCIsInR5cGUiOiJzdHJp
  bmcifSx7ImNvbnN0IjoiZXh0cmFjdCIsInR5cGUiOiJzdHJpbmcifV19LCJhcmNoaXZlIjp7ImRlc2NyaXB0aW9uIjoiQXJjaGl2
  ZSBwYXRoLiIsIm1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9LCJkaXJlY3RvcnkiOnsiZGVzY3JpcHRpb24iOiJFeHRyYWN0
  aW9uIGRpcmVjdG9yeS4gRGVmYXVsdDogY3VycmVudC4iLCJ0eXBlIjoic3RyaW5nIn0sInBhdGhzIjp7ImRlc2NyaXB0aW9uIjoi
  RmlsZXMgdG8gYXJjaGl2ZSAoY3JlYXRlKS4iLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJz
  dHJpbmcifX19fQ==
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
  eyJkZXNjcmlwdGlvbiI6IkNyZWF0ZSwgbGlzdCwgb3IgZXh0cmFjdCBVbml4IGBhcmAgYXJjaGl2ZXMgKEdOVSBzaG9ydCBuYW1l
  cywgbW9kZSBhbmQgbXRpbWUgcHJlc2VydmVkIG9uIGNyZWF0ZSkuIiwibXV0YXRlcyI6dHJ1ZSwibmFtZSI6ImFyIiwicGlwZWFi
  bGUiOmZhbHNlfQ==
`;
export const arTool: ToolSpec<ArInput> = toolSpec<ArInput>(AR_META, [arSchema, runAr]);
