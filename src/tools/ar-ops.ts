import * as path from 'node:path';
import {
  type ArchiveMember,
  extractionRoot,
  planArchiveTarget,
  runArchiveExtraction,
  safeMemberName,
  writeArchiveFile,
} from '../core/archive-util.js';
import type { BigIntStats, Stats } from 'node:fs';
import {
  type Ctx,
  textResult,
  type ToolResult,
} from '../core/types.js';
import { fromErrno, FsError } from '../core/errors.js';
import { outputBoundary, throwIfAborted } from '../core/safe-output.js';
import {
  SIXTEEN,
  THOUSAND,
  ZERO,
} from '../core/numbers.js';
import { bitwiseAnd } from '../core/bitwise.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { num } from '../core/fsutil.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
export type Member = ArchiveMember;
type PlannedMember = { readonly kind: 'file'; readonly member: Member }
  & { readonly target: ResolvedTarget };
export const grantArTarget = async (ctx: Ctx, archive: Ro<ResolvedTarget>): Promise<void> => {
  const grant = { boundary: outputBoundary(archive.full), target: archive };
  const grants = [grant];
  await ctx.permission.assert(grants);
};
export const listMembers = (members: Ro<readonly Member[]>): ToolResult => {
  const lines: string[] = members.map((member: Ro<Member>): string => `${member.name}\n`);
  return textResult(lines.join(''), { members: lines.length });
};
const memberFor = async (ctx: Ctx, requested: string): Promise<Member> => {
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
  const boundary: string = outputBoundary(target.full);
  await ctx.permission.assert([{ boundary, target }]);
  const stats: Stats | BigIntStats = await ctx.sandbox.stat(target.full, requested);
  if (!stats.isFile()) {
    throw new FsError(`Not a regular file: "${requested}".`, 'not-file');
  }
  const name: string = path.basename(requested);
  if (Buffer.byteLength(name) > SIXTEEN) {
    throw new FsError(`Member name too long for the short ar format: "${name}".`, 'invalid');
  }
  return {
    data: await fs.readFile(target.full).catch((error: unknown): never => {
      throw fromErrno(error);
    }),
    gid: Number(stats.gid),
    mode: bitwiseAnd(Number(stats.mode), OCTAL_7777),
    mtime: Math.floor(num(stats.mtimeMs) / THOUSAND),
    name,
    uid: Number(stats.uid),
  };
};
export const createMembers = async (ctx: Ctx, paths: readonly string[] | undefined): Promise<Member[]> => {
  const requestedPaths: readonly string[] = paths ?? [];
  if (requestedPaths.length === ZERO) {
    throw mk(new FsError('create requires paths.', 'invalid'), /m1fl/u);
  }
  const members: Member[] = [];
  await eachSequential(requestedPaths.entries(), async ([, requested]): Promise<void> => {
    throwIfAborted(ctx.signal);
    const member: Member = await memberFor(ctx, requested);
    members.push(member);
  });
  return members;
};
export const extractMembers = async (
  ctx: Ctx,
  members: Ro<readonly Member[]>,
  directory: string | undefined,
): Promise<void> => {
  const root: ResolvedTarget = await extractionRoot(ctx, directory);
  await runArchiveExtraction(ctx, {
    nameOf: (item: Ro<PlannedMember>): string => item.member.name,
    plan: async (member: Ro<Member>): Promise<PlannedMember> => ({
      kind: 'file',
      member,
      target: await planArchiveTarget(
        ctx,
        root.full,
        safeMemberName(member.name),
        'file',
      ),
    }),
    root,
    sources: members,
    write: async (item: Extract<Exclude<Extract<Ro<PlannedMember>, unknown>, never>, unknown>): Promise<void> => {
      await writeArchiveFile(
        ctx,
        item.target.full,
        item.member.data,
        item.member.mode,
      );
    },
  });
};
