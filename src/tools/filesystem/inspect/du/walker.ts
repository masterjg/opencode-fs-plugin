import type { Entry as DuEntry } from '@/tools/filesystem/inspect/du/entry.js';
import type { Usage as DuUsage } from '@/tools/filesystem/inspect/du/usage.js';
import type { WalkRequest as DuWalkRequest } from '@/tools/filesystem/inspect/du/walk-request.js';

import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';
import type { TreeWalker } from '@/core/fs/traversal/tree-walker.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkOptions } from '@/core/fs/traversal/walk-options.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const BLOCK_BYTES = 512;

/** Walks a directory tree and accumulates hard-link-aware du usage. */
export class Walker {
  private readonly blockBytes: number = BLOCK_BYTES;

  private readonly numbers: NumericStatConverter;

  private readonly one: number = ONE;

  private readonly walker: TreeWalker;

  private readonly zero: number = ZERO;

  /** Creates a walker backed by the injected tree walker and stat converter. */
  public constructor(walker: TreeWalker, numbers: NumericStatConverter) {
    this.walker = walker;
    this.numbers = numbers;
  }

  /** Computes usage for one entry, deduplicating non-directory hard links. */
  public usage(stats: Ro<Stats>, seen: Ro<Set<string>>): number {
    if (!stats.isDirectory() && this.numbers.toNumber(stats.nlink) > this.one) {
      const key: string = `${String(this.numbers.toNumber(stats.dev))}:${String(this.numbers.toNumber(stats.ino))}`;
      if (seen.has(key)) {
        return this.zero;
      }
      seen.add(key);
    }
    return this.numbers.toNumber(stats.blocks) * this.blockBytes;
  }

  /** Walks descendants below one root and collects usage rows. */
  public async walk(request: Ro<DuWalkRequest>): Promise<DuUsage> {
    const options: Ro<WalkOptions> = {
      concurrency: request.concurrency,
      followSymlinks: request.options.follow,
      includeHidden: true,
      ...typeof request.options.maxDepth === 'undefined' ? {} : { maxDepth: request.options.maxDepth },
      recursive: true,
      signal: request.signal,
    };
    const entries: readonly Ro<WalkEntry>[] = await this.walker.walkAll(request.root, options);
    return this.collect(entries, request);
  }

  /** Converts walk entries into local rows and a usage total. */
  private collect(entries: readonly Ro<WalkEntry>[], request: Ro<DuWalkRequest>): DuUsage {
    const local: DuEntry[] = [];
    let total: number = this.zero;
    for (const entry of entries) {
      if (!this.withinDevice(entry, request)) {
        continue;
      }
      const bytes: number = this.usage(entry.stats, request.seen);
      total += bytes;
      if (request.options.all || entry.stats.isDirectory()) {
        local.push({ bytes, path: entry.path });
      }
    }
    return { local, total };
  }

  /** Checks whether an entry stays on the starting filesystem when required. */
  private withinDevice(entry: Ro<WalkEntry>, request: Ro<DuWalkRequest>): boolean {
    return !request.options.oneFileSystem
      || this.numbers.toNumber(entry.stats.dev) === request.rootDev;
  }
}
