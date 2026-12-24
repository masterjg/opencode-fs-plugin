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
import { mutatingSinkTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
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
type TarPathsContext = Ctx;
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
    plan.excludes,
  );
  const names: string[] = await writePathArchive(
    ctx,
    plan,
    members,
  );
  return archiveResult(
    input.archive,
    names,
    input.verbose ?? false,
  );
};
const createArchive = async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>, plan: Ro<ArchivePlan>): ToolPromise => {
  const paths: readonly string[] | undefined = input.paths;
  if (typeof paths === 'undefined' || paths.length === ZERO) {
    return await createFromStream(
      ctx,
      input,
      io,
      plan,
    );
  }
  return await createFromPaths(
    ctx,
    input,
    plan,
    paths,
  );
};
const runTar = async (ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise => {
  const plan: ArchivePlan = await prepareArchive(ctx, input);
  if (input.mode === 'create') {
    return await createArchive(
      ctx,
      input,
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
    input,
    buffer,
  );
};
export const tarTool: ToolSpec<Input> = mutatingSinkTool<Input>(
  'tar',
  'Create, list or extract tar archives with common `tar` semantics (`-c`, `-x`, `-t`, `-f`, `-z`, '
  + '`-C`, `--strip-components`, `--exclude`). Create accepts `input`/`member` stream data and can '
  + 'consume pipe stdin; extraction rejects path escapes.',
  [inputSchema, runTar],
);
