import * as path from 'node:path';
import { archiveSourceName, throwIfAborted } from '../core/safe-output.js';
import type { BigIntStats, Stats } from 'node:fs';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import type { Member } from './tar-common.js';
import type picomatch from 'picomatch';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';
import { walkArchiveMembers } from '../core/archive-util.js';
import type { WalkEntry } from '../core/fsutil.js';

class ArchiveCollector {
  private readonly collected: Member[] = [];

  private readonly excludedDirs: string[] = [];

  /** Adds one or more collected members. @param members - Members to append. */
  public add(...members: readonly DeepReadonly<Member>[]): void {
    this.collected.push(...members);
  }

  /**
   * Builds the walk filter that tracks excluded directories.
   *
   * @param excludes - Optional exclude matcher. @returns Entry include callback.
   */
  public include(
    excludes: DeepReadonly<picomatch.Matcher | undefined>,
  ): (entry: DeepReadonly<WalkEntry>, member: string) => boolean {
    return (entry: DeepReadonly<WalkEntry>, member: string): boolean => {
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

  /** Returns all collected members. @returns Members in collection order. */
  public values(): Member[] {
    return this.collected;
  }
}

interface RequestedArchive {
  readonly collector: DeepReadonly<ArchiveCollector>;
  readonly createBase: string;
  readonly ctx: DeepReadonly<RunContext>;
  readonly excludes: DeepReadonly<picomatch.Matcher | undefined>;
  readonly requested: string;
}

const addDirectoryMembers = async (
  request: DeepReadonly<RequestedArchive>,
  target: string,
  name: string,
): Promise<void> => {
  const {
    collector,
    ctx,
    excludes,
  } = request;
  collector.add(
    ...await walkArchiveMembers(target, name, {
      concurrency: ctx.concurrency,
      include: collector.include(excludes),
      signal: ctx.signal,
    }),
  );
};

const appendRequested = async function appendRequested(request: DeepReadonly<RequestedArchive>): Promise<void> {
  const {
    collector,
    createBase,
    ctx,
    requested,
  } = request;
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
  collector.add({
    full: target.full,
    name,
    stats,
  });
  if (stats.isDirectory()) {
    await addDirectoryMembers(
      request,
      target.full,
      name,
    );
  }
};

export const collectRequested = async (
  ctx: DeepReadonly<RunContext>,
  requestedPaths: DeepReadonly<string[]>,
  createBase: string,
  excludes: picomatch.Matcher | undefined,
): Promise<Member[]> => {
  const collector: ArchiveCollector = new ArchiveCollector();
  await eachSequential(requestedPaths, async (requested): Promise<void> => {
    await appendRequested({
      collector,
      createBase,
      ctx,
      excludes,
      requested,
    });
  });
  return collector.values();
};
