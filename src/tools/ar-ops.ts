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
import { fromErrno, FsError } from '../core/errors.js';
import { outputBoundary, throwIfAborted } from '../core/safe-output.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import {
  SIXTEEN,
  THOUSAND,
  ZERO,
} from '../core/numbers.js';
import { bitwiseAnd } from '../core/bitwise.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { num } from '../core/fsutil.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';

/** One parsed ar member record. */
export type Member = ArchiveMember;

interface PlannedMember {
  readonly kind: 'file';
  readonly member: Member;
  readonly target: ResolvedTarget;
}

/**
 * Grants access to the resolved ar archive path.
 *
 * @param ctx - Run context.
 * @param archive - Resolved archive path.
 * @returns Nothing.
 */
export const grantArTarget = async (
  ctx: DeepReadonly<RunContext>,
  archive: DeepReadonly<ResolvedTarget>,
): Promise<void> => {
  const grant = { boundary: outputBoundary(archive.full), target: archive };
  const grants = [grant];
  await ctx.permission.assert(grants);
};

/**
 * Renders the archive-style member listing.
 *
 * @param members - Selected members.
 * @returns The listing result.
 */
export const listMembers = (members: DeepReadonly<readonly Member[]>): ToolResult => {
  const lines: string[] = members.map((member: DeepReadonly<Member>): string => `${member.name}\n`);
  return textResult(lines.join(''), { members: lines.length });
};

/**
 * Reads one regular file and builds its ar member record.
 *
 * @param ctx - Run context.
 * @param requested - Source path to read.
 * @returns The member record.
 */
export const memberFor = async (ctx: DeepReadonly<RunContext>, requested: string): Promise<Member> => {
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

/**
 * Validates and reads every requested member for a new archive.
 *
 * @param ctx - Run context.
 * @param paths - Requested source paths.
 * @returns Members in request order.
 */
export const createMembers = async (
  ctx: DeepReadonly<RunContext>,
  paths: readonly string[] | undefined,
): Promise<Member[]> => {
  const requestedPaths: readonly string[] = paths ?? [];
  if (requestedPaths.length === ZERO) {
    throw new FsError('create requires paths.', 'invalid');
  }
  const members: Member[] = [];
  await eachSequential(requestedPaths.entries(), async ([, requested]): Promise<void> => {
    throwIfAborted(ctx.signal);
    const member: Member = await memberFor(ctx, requested);
    members.push(member);
  });
  return members;
};

/**
 * Extracts selected ar members under the requested directory.
 *
 * @param ctx - Run context.
 * @param members - Members to extract.
 * @param directory - Destination directory, or undefined for the current one.
 * @returns Nothing.
 */
export const extractMembers = async (
  ctx: DeepReadonly<RunContext>,
  members: DeepReadonly<readonly Member[]>,
  directory: string | undefined,
): Promise<void> => {
  const root: ResolvedTarget = await extractionRoot(ctx, directory);
  await runArchiveExtraction(ctx, {
    nameOf: (item: DeepReadonly<PlannedMember>): string => item.member.name,
    plan: async (member: DeepReadonly<Member>): Promise<PlannedMember> => ({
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
    write: async (item: DeepReadonly<PlannedMember>): Promise<void> => {
      await writeArchiveFile(
        ctx,
        item.target.full,
        item.member.data,
        item.member.mode,
      );
    },
  });
};
