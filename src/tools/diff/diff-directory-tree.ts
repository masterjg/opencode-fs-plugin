import * as path from 'node:path';
import type { AbortSignalChecking } from '@/core/runtime/abort/abort-signal-checking.js';
import type { DiffEntry } from './diff-entry.js';
import type { DiffInput } from './diff-input.js';
import type { DiffPair } from './diff-pair.js';
import type { DirectoryEntryFinder } from './directory-entry-finder.js';
import type { DirectoryTreeCollector } from './directory-tree-collector.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

interface OptionalPairStats {
  readonly left: Stats | undefined;
  readonly right: Stats | undefined;
}

interface PairStats {
  readonly left: Stats;
  readonly right: Stats;
}

/** Recursively collects diff entries for a directory pair. */
export class DiffDirectoryTree implements DirectoryTreeCollector {
  private readonly entries: DirectoryEntryFinder;

  private readonly signalChecker: AbortSignalChecking = new FsAbortSignalChecker();

  public constructor(entries: Ro<DirectoryEntryFinder>) {
    this.entries = entries;
  }

  private static async optionalLstat(ctx: Ro<RunContext>, file: string): Promise<Stats | undefined> {
    try {
      return await ctx.runtime.fs.lstat(file);
    } catch {
      return NO_VALUE;
    }
  }

  private static async statsFor(
    ctx: Ro<RunContext>,
    paths: Ro<DiffPair>,
  ): Promise<OptionalPairStats> {
    const left: Stats | undefined = await DiffDirectoryTree.optionalLstat(ctx, paths.left);
    const right: Stats | undefined = await DiffDirectoryTree.optionalLstat(ctx, paths.right);
    return {
      left,
      right,
    };
  }

  /** Collects sorted diff entries for one directory pair. */
  public async collect(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    pair: Ro<DiffPair>,
  ): Promise<DiffEntry[]> {
    const items: DiffEntry[] = [];
    const names: Set<string> = await this.entries.collectNames(
      ctx,
      input,
      [pair.left, pair.right],
    );
    await ctx.tasks.eachSequential([...names].sort(), async (name: string): Promise<void> => {
      const entries: DiffEntry[] = await this.collectEntry(
        ctx,
        input,
        pair,
        name,
      );
      items.push(...entries);
    });
    return items;
  }

  private async collectEntry(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    pair: Ro<DiffPair>,
    name: string,
  ): Promise<DiffEntry[]> {
    this.signalChecker.check(ctx.signal);
    const paths: DiffPair = {
      left: path.join(pair.left, name),
      right: path.join(pair.right, name),
    };
    const stats: OptionalPairStats = await DiffDirectoryTree.statsFor(ctx, paths);
    if (typeof stats.left === 'undefined' || typeof stats.right === 'undefined') {
      return [this.entries.missingItem(
        pair,
        name,
        typeof stats.left !== 'undefined',
      )];
    }
    return await this.entryFor(ctx, input, paths, {
      left: stats.left,
      right: stats.right,
    });
  }

  private async entryFor(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    paths: Ro<DiffPair>,
    stats: Ro<PairStats>,
  ): Promise<DiffEntry[]> {
    if (stats.left.isDirectory() && stats.right.isDirectory()) {
      return await this.collect(
        ctx,
        input,
        paths,
      );
    }
    if (stats.left.isDirectory() !== stats.right.isDirectory()) {
      return [{
        kind: 'text',
        text: `File ${paths.left} is a directory while file ${paths.right} is not\n`,
      }];
    }
    return [{
      kind: 'file',
      left: paths.left,
      right: paths.right,
    }];
  }
}
