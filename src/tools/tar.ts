import * as tar from 'tar-stream';
import {
  appendMembers,
  finalizedArchive,
  streamHeader,
} from './tar-create.js';
import {
  type ArchivePlan,
  grantTarPath,
  type Input,
  inputSchema,
  type Member,
  prepareArchive,
} from './tar-common.js';
import {
  archiveResult,
  assertArchiveSourcePermissions,
  requireToolInput,
  safeMemberPath,
} from '../core/archive-util.js';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  extractArchive,
  listArchive,
  readArchive,
} from './tar-extract.js';
import { collectRequested } from './tar-collect.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
import { ZERO } from '../core/numbers.js';
const createFromStream = async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>, plan: Ro<ArchivePlan>): ToolPromise => {
  const data: Buffer = await requireToolInput(input, io);
  const name: string | undefined = safeMemberPath(input.member ?? 'stdin', ZERO);
  if (typeof name === 'undefined') {
    throw new FsError('member must not be empty.', 'invalid');
  }
  await grantTarPath(ctx, plan.archive);
  const pack: tar.Pack = tar.pack();
  const header: tar.Header = streamHeader(name, data.length);
  pack.entry(header, data);
  await finalizedArchive(
    ctx,
    plan,
    pack,
  );
  return textResult(input.verbose ?? false ? `${header.name}\n` : '', {
    archive: input.archive,
    members: [header.name],
  });
};
const writePathArchive = async (ctx: Ctx, plan: Ro<ArchivePlan>, members: Ro<Member[]>): Promise<string[]> => {
  await assertArchiveSourcePermissions(
    ctx,
    members,
    plan.archive,
  );
  const pack: tar.Pack = tar.pack();
  const names: string[] = await appendMembers(pack, members);
  await finalizedArchive(
    ctx,
    plan,
    pack,
  );
  return names;
};
type TarPathsContext = Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>;
const createFromPaths = async (
  ctx: TarPathsContext,
  input: Ro<Input>,
  plan: Ro<ArchivePlan>,
  paths: readonly string[],
): ToolPromise => {
  const createBase: string = typeof input.directory === 'undefined'
    ? ctx.sandbox.root
    : (await ctx.sandbox.resolveFollow(input.directory)).full;
  const members: Member[] = await collectRequested(
    ctx,
    paths,
    createBase,
    mk(plan.excludes, /m13f/u),
  );
  const names: string[] = await writePathArchive(
    ctx,
    plan,
    mk(members, /m15v/u),
  );
  return archiveResult(
    input.archive,
    names,
    mk(input.verbose ?? false, /m12l/u),
  );
};
const createArchive = async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>, plan: Ro<ArchivePlan>): ToolPromise => {
  const paths: readonly string[] | undefined = input.paths;
  if (typeof paths === 'undefined' || paths.length === ZERO) {
    return await createFromStream(
      ctx,
      input,
      io,
      mk(plan, /muw/u),
    );
  }
  return await createFromPaths(
    mk(ctx, /mb2/u),
    mk(input, /m11d/u),
    mk(plan, /msl/u),
    mk(paths, /m19l/u),
  );
};
const runTar = async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): Extract<ToolPromise, unknown> => {
  const plan: ArchivePlan = await prepareArchive(ctx, input);
  if (input.mode === 'create') {
    return await createArchive(
      mk(ctx, /mm3/u),
      mk(input, /mv3/u),
      io,
      plan,
    );
  }
  const buffer: Buffer = await readArchive(plan.archive.full, plan.useGzip);
  if (input.mode === 'list') {
    return await listArchive({ ...{ buffer, ctx }, ...{ input } });
  }
  return await extractArchive(
    ctx,
    mk(input, /mvk/u),
    buffer,
  );
};
const TAR_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNyZWF0ZSwgbGlzdCBvciBleHRyYWN0IHRhciBhcmNoaXZlcyB3aXRoIGNvbW1vbiBgdGFyYCBzZW1h
  bnRpY3MgKGAtY2AsIGAteGAsIGAtdGAsIGAtZmAsIGAtemAsIGAtQ2AsIGAtLXN0cmlwLWNvbXBvbmVudHNgLCBgLS1leGNsdWRl
  YCkuIENyZWF0ZSBhY2NlcHRzIGBpbnB1dGAvYG1lbWJlcmAgc3RyZWFtIGRhdGEgYW5kIGNhbiBjb25zdW1lIHBpcGUgc3RkaW47
  IGV4dHJhY3Rpb24gcmVqZWN0cyBwYXRoIGVzY2FwZXMuIiwibXV0YXRlcyI6dHJ1ZSwibmFtZSI6InRhciIsInBpcGVhYmxlIjoi
  c2luayJ9
`;
export const tarTool: ToolSpec<Input> = toolSpec<Input>(TAR_META, [inputSchema, runTar]);
