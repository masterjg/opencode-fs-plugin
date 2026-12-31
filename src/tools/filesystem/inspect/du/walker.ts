import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Entry as DuEntry } from '@/tools/filesystem/inspect/du/entry.js';
import type { Usage as DuUsage } from '@/tools/filesystem/inspect/du/usage.js';
import type { WalkRequest as DuWalkRequest } from '@/tools/filesystem/inspect/du/walk-request.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';
import type { TreeWalker } from '@/core/fs/traversal/tree-walker.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkOptions } from '@/core/fs/traversal/walk-options.js';

const BLOCK_BYTES = 512;

/**
 * Walks a directory tree and accumulates hard-link-aware du usage.
 */
export class Walker {
  private readonly blockBytes: number = BLOCK_BYTES;

  private readonly numbers: NumericStatConverter;

  private readonly walker: TreeWalker;

  /**
   * Creates a walker backed by the injected tree walker and stat converter.
   *
   * @param walker The walker input.
   * @param numbers The numbers input.
   */
  public constructor(walker: TreeWalker, numbers: NumericStatConverter) {
    this.walker = walker;
    this.numbers = numbers;
  }

  /**
   * Checks whether an entry is listed under the output depth and type rules.
   *
   * @param entry The entry input.
   * @param request The request input.
   * @returns The resulting value.
   */
  private static listed(entry: Ro<WalkEntry>, request: Ro<DuWalkRequest>): boolean {
    if (!request.options.all && !entry.stats.isDirectory()) {
      return false;
    }
    const maxDepth: number | undefined = request.options.maxDepth;
    if (typeof maxDepth === 'undefined') {
      return true;
    }
    const relative: string = path.relative(request.root, entry.path);
    return relative.split(path.sep).length <= maxDepth;
  }

  /**
   * Computes usage for one entry, deduplicating non-directory hard links.
   *
   * @param stats The stats input.
   * @param seen The seen input.
   * @returns The resulting value.
   */
  public usage(stats: Ro<Stats>, seen: Ro<Set<string>>): number {
    if (!stats.isDirectory() && this.numbers.toNumber(stats.nlink) > CollectionSizes.single) {
      const key: string = `${String(this.numbers.toNumber(stats.dev))}:${String(this.numbers.toNumber(stats.ino))}`;
      if (seen.has(key)) {
        return CollectionSizes.empty;
      }
      seen.add(key);
    }
    return this.numbers.toNumber(stats.blocks) * this.blockBytes;
  }

  /**
   * Walks descendants below one root and collects usage rows.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public async walk(request: Ro<DuWalkRequest>): Promise<DuUsage> {
    const options: Ro<WalkOptions> = {
      concurrency: request.concurrency,
      followSymlinks: request.options.follow,
      includeHidden: true,
      recursive: true,
      signal: request.signal,
    };
    const entries: readonly Ro<WalkEntry>[] = await this.walker.walkAll(request.root, options);
    return this.collect(entries, request);
  }

  /**
   * Converts walk entries into local rows and a usage total.
   *
   * @param entries The entries input.
   * @param request The request input.
   * @returns The resulting value.
   */
  private collect(entries: readonly Ro<WalkEntry>[], request: Ro<DuWalkRequest>): DuUsage {
    const local: DuEntry[] = [];
    let total: number = CollectionSizes.empty;
    for (const entry of entries) {
      if (!this.withinDevice(entry, request)) {
        continue;
      }
      const bytes: number = this.usage(entry.stats, request.seen);
      total += bytes;
      if (Walker.listed(entry, request)) {
        local.push({ bytes, path: entry.path });
      }
    }
    return { local, total };
  }

  /**
   * Checks whether an entry stays on the starting filesystem when required.
   *
   * @param entry The entry input.
   * @param request The request input.
   * @returns The resulting value.
   */
  private withinDevice(entry: Ro<WalkEntry>, request: Ro<DuWalkRequest>): boolean {
    return !request.options.oneFileSystem
      || this.numbers.toNumber(entry.stats.dev) === request.rootDev;
  }
}
