import * as path from 'node:path';
import {
  archiveName,
  type ArchiveWalkOptions,
  type SourceMember,
} from './archive-common.js';
import { walkAll, type WalkEntry } from './fsutil.js';
import type { DeepReadonly } from './readonly.js';
import { mapLimit } from './parallel.js';
import { outputBoundary } from './safe-output.js';
import type { ResolvedTarget } from './sandbox.js';
import type { RunContext } from './types.js';

/**
 * Asserts source permissions plus the archive output permission.
 *
 * @param ctx - Run context.
 * @param members - Collected source members.
 * @param archive - Archive output target.
 * @returns Nothing.
 */
export const assertArchiveSourcePermissions = async function assertArchiveSourcePermissions(
  ctx: DeepReadonly<RunContext>,
  members: DeepReadonly<readonly SourceMember[]>,
  archive: DeepReadonly<ResolvedTarget>,
): Promise<void> {
  const entries: { boundary: string; target: ResolvedTarget }[] = await mapLimit(
    members,
    ctx.concurrency,
    async (member: DeepReadonly<SourceMember>): Promise<{ boundary: string; target: ResolvedTarget }> => ({
      boundary: member.stats.isDirectory() ? member.full : path.dirname(member.full),
      target: await ctx.sandbox.resolveExisting(member.full, { allowRoot: true }),
    }),
    ctx.signal,
  );
  await ctx.permission.assert([...entries, { boundary: outputBoundary(archive.full), target: archive }]);
};

/**
 * Collects a tree's descendants as archive source members.
 *
 * @param full - Directory path.
 * @param name - Archive member name of the directory.
 * @param options - Traversal options and optional member filter.
 * @returns Descendant source members in walk order.
 */
export const walkArchiveMembers = async function walkArchiveMembers(
  full: string,
  name: string,
  options: DeepReadonly<ArchiveWalkOptions>,
): Promise<SourceMember[]> {
  const walked: WalkEntry[] = await walkAll(full, {
    concurrency: options.concurrency,
    includeHidden: true,
    recursive: true,
    signal: options.signal,
  });
  return walked.flatMap((entry: DeepReadonly<WalkEntry>): SourceMember[] => {
    const member: string = `${name}/${archiveName(path.relative(full, entry.path))}`;
    if (!(options.include?.(entry, member) ?? true)) {
      return [];
    }
    return [
      {
        full: entry.path,
        name: member,
        stats: entry.stats,
      },
    ];
  });
};
