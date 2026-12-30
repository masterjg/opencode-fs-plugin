import * as path from 'node:path';
import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { Entry as DiffDirectoryEntry } from '@/tools/text/compare/diff/directory/entry.js';
import type { Entry as DiffEntry } from '@/tools/text/compare/diff/entry.js';
import type { Input as DiffInput } from '@/tools/text/compare/diff/input.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { PathPair } from '@/core/contracts/path-pair.js';
import type { Ro } from '@/core/readonly/ro.js';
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

/**
 * Recursively collects diff entries for a directory pair.
 */
export class Tree {
  private readonly entries: DiffDirectoryEntry;

  private readonly signalChecker: AbortSignalChecking = new FsAbortSignalChecker();

  /**
   * Creates the tree instance.
   *
   * @param entries The entries input.
   */
  public constructor(entries: DiffDirectoryEntry) {
    this.entries = entries;
  }

  /**
   * Handles the optional lstat operation.
   *
   * @param ctx The ctx input.
   * @param file The file input.
   * @returns The resulting value.
   */
  private static async optionalLstat(ctx: Ro<RunContext>, file: string): Promise<Stats | undefined> {
    try {
      return await ctx.runtime.fs.lstat(file);
    } catch {
      return NO_VALUE;
    }
  }

  /**
   * Handles the stats for operation.
   *
   * @param ctx The ctx input.
   * @param paths The paths input.
   * @returns The resulting value.
   */
  private static async statsFor(
    ctx: Ro<RunContext>,
    paths: Ro<PathPair>,
  ): Promise<OptionalPairStats> {
    const left: Stats | undefined = await Tree.optionalLstat(ctx, paths.left);
    const right: Stats | undefined = await Tree.optionalLstat(ctx, paths.right);
    return {
      left,
      right,
    };
  }

  /**
   * Collects sorted diff entries for one directory pair.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param pair The pair input.
   * @returns The resulting value.
   */
  public async collect(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    pair: Ro<PathPair>,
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

  /**
   * Collects the entry.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param pair The pair input.
   * @param name The name input.
   * @returns The resulting value.
   */
  private async collectEntry(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    pair: Ro<PathPair>,
    name: string,
  ): Promise<DiffEntry[]> {
    this.signalChecker.check(ctx.signal);
    const paths: PathPair = {
      left: path.join(pair.left, name),
      right: path.join(pair.right, name),
    };
    const stats: OptionalPairStats = await Tree.statsFor(ctx, paths);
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

  /**
   * Handles the directory pair operation.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param paths The paths input.
   * @returns The resulting value.
   */
  private async directoryPair(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    paths: Ro<PathPair>,
  ): Promise<DiffEntry[]> {
    if (!(input.recursive ?? false)) {
      return [{
        kind: 'common-directory',
        text: `Common subdirectories: ${paths.left} and ${paths.right}\n`,
      }];
    }
    return await this.collect(
      ctx,
      input,
      paths,
    );
  }

  /**
   * Handles the entry for operation.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param paths The paths input.
   * @param stats The stats input.
   * @returns The resulting value.
   */
  private async entryFor(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    paths: Ro<PathPair>,
    stats: Ro<PairStats>,
  ): Promise<DiffEntry[]> {
    if (stats.left.isDirectory() && stats.right.isDirectory()) {
      return await this.directoryPair(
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
