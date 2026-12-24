import * as path from 'node:path';
import {
  archiveName,
  assertArchiveSourcePermissions,
  requireToolInput,
  resolveArchiveRequest,
  safeMemberPath,
  walkArchiveMembers,
  writeArchiveOutput,
} from '../core/archive-util.js';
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
import { OCTAL_644 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { throwIfAborted } from '../core/safe-output.js';
import { ZipFile as ZipWriter } from 'yazl';

type StreamCreateRequest = { readonly archive: ResolvedTarget; readonly ctx: RunContext }
  & { readonly input: ZipInput; readonly io: IO };
export const createFromStream = async (
  request: Ro<StreamCreateRequest>,
): ToolPromise => {
  const { ctx, input } = request;
  const { io, archive } = request;
  const data: Buffer = await requireToolInput(input, io);
  const name: string | undefined = safeMemberPath(input.member ?? 'stdin');
  if (typeof name === 'undefined') {
    throw new FsError('member must not be empty.', 'invalid');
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
  return textResult('', { archive: input.archive, members: ONE });
};
const collectRequested = async function collectRequested(ctx: Ctx, requestedPaths: Ro<string[]>): Promise<Member[]> {
  throwIfAborted(ctx.signal);
  const members: Member[] = [];
  await eachSequential(requestedPaths, async (requested): Promise<void> => {
    const { stats, target } = await resolveArchiveRequest(ctx, requested);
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
  return members;
};
type ZipPathsContext = Extract<Ctx, object>;
export const createFromPaths = async (
  ctx: ZipPathsContext,
  input: Ro<ZipInput>,
  requestedPaths: Ro<string[]>,
  archive: Ro<ResolvedTarget>,
): ToolPromise => {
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
  const finished: Buffer = await finishZip(writer);
  await writeArchiveOutput(
    ctx,
    archive.full,
    finished,
  );
  return textResult('', { archive: input.archive, members: members.length });
};
