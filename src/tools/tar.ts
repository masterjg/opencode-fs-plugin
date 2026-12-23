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
  extractArchive,
  listArchive,
  readArchive,
} from './tar-extract.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { collectRequested } from './tar-collect.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { ZERO } from '../core/numbers.js';

/**
 * Creates a one-member archive from inline text or piped stdin.
 *
 * @param ctx - Run context. @param input - Validated tar input. @param io - Tool IO carrying stdin.
 * @param plan - Resolved archive plan. @returns The tool result. @remarks The default member name is `stdin`.
 */
const createFromStream = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  io: DeepReadonly<IO>,
  plan: DeepReadonly<ArchivePlan>,
): Promise<ToolResult> => {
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

/**
 * Creates an archive from the requested filesystem paths.
 *
 * @param ctx - Run context. @param input - Validated tar input. @param plan - Resolved archive plan.
 * @returns The tool result.
 */
const writePathArchive = async (
  ctx: DeepReadonly<RunContext>,
  plan: DeepReadonly<ArchivePlan>,
  members: DeepReadonly<Member[]>,
): Promise<string[]> => {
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

const createFromPaths = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  plan: DeepReadonly<ArchivePlan>,
  paths: readonly string[],
): Promise<ToolResult> => {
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

const createArchive = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  io: DeepReadonly<IO>,
  plan: DeepReadonly<ArchivePlan>,
): Promise<ToolResult> => {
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

/**
 * Executes one tar request.
 *
 * @param ctx - Run context. @param input - Validated tar input. @param io - Tool IO for stream create.
 * @returns The tool result.
 */
const runTar = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  io: DeepReadonly<IO>,
): Promise<ToolResult> => {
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
    return await listArchive({
      buffer,
      ctx,
      input,
    });
  }
  return await extractArchive(
    ctx,
    input,
    buffer,
  );
};
const tarDescriptor = {
  description:
    'Create, list or extract tar archives with common `tar` semantics (`-c`, `-x`, `-t`, `-f`, `-z`, `-C`, '
    + '`--strip-components`, `--exclude`). Create accepts `input`/`member` stream data and can consume pipe stdin; '
    + 'extraction rejects path escapes.',
  name: 'tar',
  run: runTar,
};
export const tarTool: ToolSpec<Input> = {
  ...tarDescriptor,
  mutates: true,
  pipeable: 'sink',
  schema: inputSchema,
};
