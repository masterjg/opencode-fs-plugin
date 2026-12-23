import * as path from 'node:path';
import {
  archiveName,
  assertArchiveSourcePermissions,
  requireToolInput,
  safeMemberPath,
  walkArchiveMembers,
  writeArchiveOutput,
} from '../core/archive-util.js';
import type { BigIntStats, Stats } from 'node:fs';
import {
  finishZip,
  grantZipPath,
  type Member,
  type ZipInput,
} from './zip-common.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import {
  ONE,
  SIX,
  ZERO,
} from '../core/numbers.js';
import { addMembers } from './zip-writer.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { OCTAL_644 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { throwIfAborted } from '../core/safe-output.js';
import { ZipFile as ZipWriter } from 'yazl';

interface StreamCreateRequest {
  readonly archive: ResolvedTarget;
  readonly ctx: RunContext;
  readonly input: ZipInput;
  readonly io: IO;
}

/**
 * Creates a one-member ZIP from inline text or piped stdin.
 *
 * @param ctx - Run context.
 * @param input - Validated zip input.
 * @param io - Tool IO carrying stdin.
 * @param archive - Resolved output target.
 * @returns The tool result.
 */
export const createFromStream = async ({
  ctx,
  input,
  io,
  archive,
}: DeepReadonly<StreamCreateRequest>): Promise<ToolResult> => {
  const data: Buffer = await requireToolInput(input, io);
  const name: string | undefined = safeMemberPath(input.member ?? 'stdin');
  if (typeof name === 'undefined') {
    throw new FsError('member must not be empty.', 'invalid');
  }
  await grantZipPath(ctx, archive);
  const writer: ZipWriter = new ZipWriter();
  const level: number = input.level ?? SIX;
  writer.addBuffer(data, archiveName(name), {
    compress: level !== ZERO,
    compressionLevel: level,
    mode: OCTAL_644,
    mtime: new Date(),
  });
  await writeArchiveOutput(
    ctx,
    archive.full,
    await finishZip(writer),
  );
  return textResult('', { archive: input.archive, members: ONE });
};

/**
 * Collects requested paths and their directory descendants as members.
 *
 * @param ctx - Run context. @param requestedPaths - Requested source paths.
 * @returns Collected members in walk order. @remarks Directory sources are walked with hidden entries included.
 */
const collectRequested = async function collectRequested(
  ctx: DeepReadonly<RunContext>,
  requestedPaths: DeepReadonly<string[]>,
): Promise<Member[]> {
  throwIfAborted(ctx.signal);
  const members: Member[] = [];
  await eachSequential(requestedPaths, async (requested): Promise<void> => {
    throwIfAborted(ctx.signal);
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    const base: string = path.basename(path.resolve(requested));
    const member: Member = {
      full: target.full,
      name: base,
      stats,
    };
    members.push(member);
    if (!stats.isDirectory()) {
      return;
    }
    members.push(
      ...await walkArchiveMembers(target.full, base, {
        concurrency: ctx.concurrency,
        signal: ctx.signal,
      }),
    );
  });
  return members;
};

/**
 * Creates a ZIP from the requested filesystem paths.
 *
 * @param ctx - Run context.
 * @param input - Validated zip input.
 * @param requestedPaths - Requested source paths.
 * @param archive - Resolved output target.
 * @returns The tool result.
 */
export const createFromPaths = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<ZipInput>,
  requestedPaths: DeepReadonly<string[]>,
  archive: DeepReadonly<ResolvedTarget>,
): Promise<ToolResult> => {
  const members: Member[] = await collectRequested(ctx, requestedPaths);
  await assertArchiveSourcePermissions(
    ctx,
    members,
    archive,
  );
  const writer: ZipWriter = new ZipWriter();
  await addMembers(
    ctx,
    writer,
    members,
    input.level ?? SIX,
  );
  await writeArchiveOutput(
    ctx,
    archive.full,
    await finishZip(writer),
  );
  return textResult('', { archive: input.archive, members: members.length });
};
