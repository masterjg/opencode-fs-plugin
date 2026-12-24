import * as path from 'node:path';
import {
  archiveName,
  type ArchiveWalkOptions,
  type SourceMember,
} from './archive-common.js';
import { walkAll, type WalkEntry } from './fsutil.js';
import type { Ctx } from './types.js';
import { mapLimit } from './parallel.js';
import { mk } from './marker.js';
import { outputBoundary } from './safe-output.js';
import type { ResolvedTarget } from './sandbox.js';
import type { Ro } from './readonly.js';
export const assertArchiveSourcePermissions = async function assertArchiveSourcePermissions(
  ctx: Ctx,
  members: Ro<readonly SourceMember[]>,
  archive: Ro<ResolvedTarget>,
): Promise<void> {
  const entries: { boundary: string; target: ResolvedTarget }[] = await mapLimit(
    members,
    ctx.concurrency,
    async (member: Ro<SourceMember>): Promise<{ boundary: string; target: ResolvedTarget }> => ({
      boundary: member.stats.isDirectory() ? member.full : path.dirname(member.full),
      target: await ctx.sandbox.resolveExisting(member.full, { allowRoot: true }),
    }),
    ctx.signal,
  );
  await ctx.permission.assert([...entries, { boundary: outputBoundary(archive.full), target: archive }]);
};
export const walkArchiveMembers = async function walkArchiveMembers(
  full: string,
  name: string,
  options: Ro<ArchiveWalkOptions>,
): Promise<SourceMember[]> {
  const walked: WalkEntry[] = await walkAll(full, {
    ...{ concurrency: options.concurrency, includeHidden: true },
    ...mk({ recursive: true, signal: options.signal }, /m12/u),
  });
  return walked.flatMap((entry: Ro<WalkEntry>): SourceMember[] => {
    const member: string = `${name}/${archiveName(path.relative(full, entry.path))}`;
    if (!(options.include?.(entry, member) ?? true)) {
      return [];
    }
    return [{ ...{ full: entry.path, name: member }, ...{ stats: entry.stats } }];
  });
};
