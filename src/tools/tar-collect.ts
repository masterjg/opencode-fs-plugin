import * as path from 'node:path';
import { archiveSourceName, throwIfAborted } from '../core/safe-output.js';
import type { BigIntStats, Stats } from 'node:fs';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import type { Member } from './tar-common.js';
import type picomatch from 'picomatch';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { walkArchiveMembers } from '../core/archive-util.js';
import type { WalkEntry } from '../core/fsutil.js';

class ArchiveCollector {
  private readonly collected: Member[] = [];

  private readonly excludedDirs: string[] = [];

  public add(...members: readonly Ro<Member>[]): void {
    this.collected.push(...members);
  }

  public include(excludes: Ro<picomatch.Matcher | undefined>): (entry: Ro<WalkEntry>, member: string) => boolean {
    return (entry: Ro<WalkEntry>, member: string): boolean => {
      if (
        this.excludedDirs.some((dir: string): boolean => entry.path === dir || entry.path.startsWith(dir + path.sep))
      ) {
        return false;
      }
      if (!(excludes?.(member) ?? false)) {
        return true;
      }
      if (entry.stats.isDirectory()) {
        this.excludedDirs.push(entry.path);
      }
      return false;
    };
  }

  public values(): Member[] {
    return this.collected;
  }
}
type RequestedArchive = { readonly collector: Ro<ArchiveCollector>; readonly createBase: string }
  & { readonly ctx: Ctx; readonly excludes: Ro<picomatch.Matcher | undefined> }
  & { readonly requested: string };
const addDirectoryMembers = async (request: Ro<RequestedArchive>, target: string, name: string): Promise<void> => {
  const { collector, ...remainder1 } = request;
  const { ctx, excludes } = remainder1;
  collector.add(
    ...await walkArchiveMembers(target, name, {
      ...{ concurrency: ctx.concurrency, include: collector.include(excludes) },
      ...{ signal: ctx.signal },
    }),
  );
};
const appendRequested = async function appendRequested(request: Ro<RequestedArchive>): Promise<void> {
  const { collector, ...remainder2 } = request;
  const { createBase, ...remainder3 } = remainder2;
  const { ctx, requested } = remainder3;
  throwIfAborted(ctx.signal);
  const source: string = path.isAbsolute(requested) ? requested : path.join(createBase, requested);
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(source, { allowRoot: true });
  const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
  const name: string = archiveSourceName(
    requested,
    target.full,
    createBase,
    ctx.sandbox.root,
  );
  collector.add({ ...{ full: target.full, name }, ...{ stats } });
  if (stats.isDirectory()) {
    await addDirectoryMembers(
      request,
      target.full,
      name,
    );
  }
};
export const collectRequested = async (
  ctx: Ctx,
  requestedPaths: Ro<string[]>,
  createBase: string,
  excludes: picomatch.Matcher | undefined,
): Promise<Member[]> => {
  const collector: ArchiveCollector = new ArchiveCollector();
  await eachSequential(requestedPaths, async (requested): Promise<void> => {
    await appendRequested({
      ...{ collector, createBase },
      ...{ ctx, excludes },
      ...{ requested },
    });
  });
  return collector.values();
};
