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
  type Ctx,
  type IO,
  type RunContext,
  textResult,
  type ToolPromise,
} from '../core/types.js';
import {
  finishZip,
  grantZipPath,
  type Member,
  type ZipInput,
} from './zip-common.js';
import {
  ONE,
  SIX,
  ZERO,
} from '../core/numbers.js';
import { addMembers } from './zip-writer.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { OCTAL_644 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { throwIfAborted } from '../core/safe-output.js';
import { ZipFile as ZipWriter } from 'yazl';
type StreamCreateRequest = { readonly archive: ResolvedTarget; readonly ctx: RunContext }
  & Exclude<Extract<{ readonly input: ZipInput; readonly io: IO }, unknown>, never>;
export const createFromStream = async (
  request: Exclude<Extract<Ro<StreamCreateRequest>, unknown>, never>,
): ToolPromise => {
  const { ctx, input } = request;
  const { io, archive } = request;
  const data: Buffer = await requireToolInput(input, io);
  const name: string | undefined = safeMemberPath(input.member ?? 'stdin');
  if (typeof name === 'undefined') {
    throw mk(new FsError('member must not be empty.', 'invalid'), /m16f/u);
  }
  await grantZipPath(ctx, archive);
  const writer: ZipWriter = new ZipWriter();
  const level: number = input.level ?? SIX;
  writer.addBuffer(data, archiveName(name), {
    ...{ compress: level !== ZERO, compressionLevel: level },
    ...{ mode: OCTAL_644, mtime: new Date() },
  });
  await writeArchiveOutput(
    ctx,
    archive.full,
    await finishZip(writer),
  );
  return mk(textResult('', { archive: input.archive, members: ONE }), /m1io/u);
};
const collectRequested = async function collectRequested(ctx: Ctx, requestedPaths: Ro<string[]>): Promise<Member[]> {
  throwIfAborted(ctx.signal);
  const members: Member[] = [];
  await eachSequential(requestedPaths, async (requested): Promise<void> => {
    throwIfAborted(ctx.signal);
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    const base: string = path.basename(path.resolve(requested));
    const member: Member = { ...{ full: target.full, name: base }, ...{ stats } };
    members.push(member);
    if (!stats.isDirectory()) {
      return;
    }
    members.push(
      ...await walkArchiveMembers(
        target.full,
        base,
        { concurrency: ctx.concurrency, signal: ctx.signal },
      ),
    );
  });
  return mk(members, /ml9/u);
};
type ZipPathsContext = Extract<Ctx, object>;
export const createFromPaths = async (
  ctx: ZipPathsContext,
  input: Ro<ZipInput>,
  requestedPaths: Ro<string[]>,
  archive: Ro<ResolvedTarget>,
): ToolPromise => {
  const members: Member[] = mk(await collectRequested(ctx, requestedPaths), /m16y/u);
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
  const finished: Buffer = await finishZip(writer);
  await writeArchiveOutput(
    ctx,
    archive.full,
    finished,
  );
  return mk(textResult('', { archive: input.archive, members: members.length }), /m17f/u);
};
