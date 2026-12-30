import * as path from 'node:path';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Entry as LsEntry } from '@/tools/filesystem/inspect/ls/entry/entry.js';
import { Sorter as LsEntrySorter } from '@/tools/filesystem/inspect/ls/entry/sorter.js';
import { NameFilter as LsNameFilter } from '@/tools/filesystem/inspect/ls/name-filter.js';
import type { Options as LsOptions } from '@/tools/filesystem/inspect/ls/options.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import type { Stats } from 'node:fs';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/**
 * Reads, filters, stats, links, and sorts one directory's ls entries.
 */
export class Reader {
  private readonly metadata: RuntimeFileMetadataReader;

  private readonly names: LsNameFilter = new LsNameFilter();

  private readonly runtime: Ro<Runtime>;

  private readonly sorter: LsEntrySorter = new LsEntrySorter();

  private readonly walker: ConcurrentTreeWalker;

  /**
   * Creates a reader backed by one runtime.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.metadata = new RuntimeFileMetadataReader({ errors, runtime });
    this.walker = new ConcurrentTreeWalker(
      runtime,
      errors,
      new EnvironmentConcurrencyResolver(runtime),
    );
  }

  /**
   * Reads, filters, stats, links, and sorts one directory's entries.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async read(ctx: Ro<RunContext>, full: string, options: Ro<LsOptions>): Promise<LsEntry[]> {
    const walked: readonly WalkEntry[] = await this.walker.walkAll(full, {
      concurrency: ctx.concurrency,
      includeHidden: true,
      recursive: false,
      signal: ctx.signal,
    });
    const byName: Map<string, Stats> = new Map(walked.map(
      (entry: Ro<WalkEntry>): [string, Stats] => [entry.name, entry.stats],
    ));
    const names: string[] = this.names.filter(walked.map((entry: Ro<WalkEntry>): string => entry.name), options);
    const entries: (LsEntry | undefined)[] = await ctx.tasks.map({
      items: names,

      /**
       * Handles the mapper operation.
       *
       * @param name The name input.
       * @returns The resulting value.
       */
      mapper: async (name: string): Promise<LsEntry | undefined> => await this.readEntry(
        full,
        name,
        byName,
      ),
      signal: ctx.signal,
    });
    const present: LsEntry[] = [];
    for (const entry of entries) {
      if (typeof entry !== 'undefined') {
        present.push(entry);
      }
    }
    return this.sorter.sort(present, options);
  }

  /**
   * Attaches a readable symlink target when available.
   *
   * @param entry The entry input.
   * @returns The resulting value.
   */
  public async withLink(entry: Ro<LsEntry>): Promise<LsEntry> {
    if (!entry.stats.isSymbolicLink()) {
      return entry;
    }
    try {
      const link: string = await this.runtime.fs.readlink(entry.full);
      return { ...entry, link };
    } catch {
      return entry;
    }
  }

  /**
   * Builds one entry, reading synthetic dot metadata on demand.
   *
   * @param full The full input.
   * @param name The name input.
   * @param byName The by name input.
   * @returns The resulting value.
   */
  private async readEntry(
    full: string,
    name: string,
    byName: Ro<ReadonlyMap<string, Stats>>,
  ): Promise<LsEntry | undefined> {
    const existing: Stats | undefined = byName.get(name);
    const target: string = path.join(full, name);
    const stats: Stats | undefined = typeof existing === 'undefined'
      ? await this.metadata.optionalLstat(target)
      : existing;
    if (typeof stats === 'undefined') {
      return NO_VALUE;
    }
    return await this.withLink({
      full: target,
      name,
      stats,
    });
  }
}
