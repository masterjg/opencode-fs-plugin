import * as path from 'node:path';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { LsEntry } from './ls-entry.js';
import { LsEntrySorter } from './sort-ls-entries.js';
import { LsNameFilter } from './ls-name-filter.js';
import type { LsOptions } from './ls-options.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import type { Stats } from 'node:fs';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/** Reads, filters, stats, links, and sorts one directory's ls entries. */
export class LsEntryReader {
  private readonly metadata: RuntimeFileMetadataReader;

  private readonly names: LsNameFilter = new LsNameFilter();

  private readonly runtime: Ro<Runtime>;

  private readonly sorter: LsEntrySorter = new LsEntrySorter();

  private readonly walker: ConcurrentTreeWalker;

  /** Creates a reader backed by one runtime. */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.metadata = new RuntimeFileMetadataReader({ errors, runtime });
    this.walker = new ConcurrentTreeWalker(runtime, errors, new EnvironmentConcurrencyResolver(runtime));
  }

  /** Reads, filters, stats, links, and sorts one directory's entries. */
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
    const names: string[] = this.names.filter(
      walked.map((entry: Ro<WalkEntry>): string => entry.name),
      options,
    );
    const entries: (LsEntry | undefined)[] = await ctx.tasks.map({
      items: names,
      mapper: async (name: string): Promise<LsEntry | undefined> => await this.readEntry(
        ctx,
        full,
        name,
        byName,
      ),
      signal: ctx.signal,
    });
    const present: LsEntry[] = entries.filter(
      (entry: LsEntry | undefined): entry is LsEntry => typeof entry !== 'undefined',
    );
    return this.sorter.sort(present, options);
  }

  /** Attaches a readable symlink target when available. */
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

  /** Builds one entry, reading synthetic dot metadata on demand. */
  private async readEntry(
    ctx: Ro<RunContext>,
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
