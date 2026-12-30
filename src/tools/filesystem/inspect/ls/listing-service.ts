import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Entry as LsEntry } from '@/tools/filesystem/inspect/ls/entry/entry.js';
import { Formatter as LsEntryFormatter } from '@/tools/filesystem/inspect/ls/entry/formatter.js';
import { Reader as LsEntryReader } from '@/tools/filesystem/inspect/ls/entry/reader.js';
import type { Input as LsInput } from '@/tools/filesystem/inspect/ls/input.js';
import type { ListingPath as LsListingPath } from '@/tools/filesystem/inspect/ls/listing-path.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Stats } from 'node:fs';

const DOT = '.';

const DOT_DOT = '..';

/**
 * Lists one resolved ls target and recurses into its subdirectories.
 */
export class ListingService {
  private readonly ctx: Ro<RunContext>;

  private readonly formatter: LsEntryFormatter;

  private readonly input: Ro<LsInput>;

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  private readonly reader: LsEntryReader;

  /**
   * Creates a per-call listing service for one run context and input.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   */
  public constructor(ctx: Ro<RunContext>, input: Ro<LsInput>) {
    this.ctx = ctx;
    this.input = input;
    this.formatter = new LsEntryFormatter(ctx.runtime);
    this.reader = new LsEntryReader(ctx.runtime);
  }

  /**
   * Reports whether a listed entry should be traversed recursively.
   *
   * @param entry The entry input.
   * @returns The resulting value.
   */
  private static isRecursible(entry: Ro<LsEntry>): boolean {
    if (entry.name === DOT || entry.name === DOT_DOT) {
      return false;
    }
    return entry.stats.isDirectory();
  }

  /**
   * Lists one resolved target as newline-joined output lines.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  public async listTarget(target: Ro<ResolvedTarget>): Promise<string> {
    const stats: Stats = await this.ctx.sandbox.lstat(target.full, target.requested);
    const lines: string[] = await this.collect({
      depth: SequenceIndexes.first,
      full: target.full,
      requested: target.requested,
      stats,
    });
    return lines.join('\n');
  }

  /**
   * Collects lines for a directory listing or a single entry.
   *
   * @param listingPath The listing path input.
   * @returns The resulting value.
   */
  private async collect(listingPath: Ro<LsListingPath>): Promise<string[]> {
    if (listingPath.stats.isDirectory() && !(this.input.directory ?? false)) {
      return await this.directoryLines(listingPath);
    }
    const entry: LsEntry = await this.reader.withLink({
      full: listingPath.full,
      name: listingPath.requested,
      stats: listingPath.stats,
    });
    return [await this.formatter.format(entry, this.input)];
  }

  /**
   * Renders one directory's header, total, entries, and recursion.
   *
   * @param listingPath The listing path input.
   * @returns The resulting value.
   */
  private async directoryLines(listingPath: Ro<LsListingPath>): Promise<string[]> {
    const lines: string[] = [];
    if (this.input.recursive ?? false) {
      lines.push(`${listingPath.requested}:`);
    }
    const entries: LsEntry[] = await this.reader.read(
      this.ctx,
      listingPath.full,
      this.input,
    );
    if (this.input.long ?? false) {
      lines.push(`total ${String(this.totalBlocks(entries))}`);
    }
    lines.push(...await this.formatter.formatAll(
      this.ctx,
      entries,
      this.input,
    ));
    lines.push(...await this.recursiveLines(entries, listingPath));
    return lines;
  }

  /**
   * Recursively renders subdirectory sections in entry order.
   *
   * @param entries The entries input.
   * @param listingPath The listing path input.
   * @returns The resulting value.
   */
  private async recursiveLines(
    entries: readonly Ro<LsEntry>[],
    listingPath: Ro<LsListingPath>,
  ): Promise<string[]> {
    if (!(this.input.recursive ?? false)) {
      return [];
    }
    const lines: string[] = [];
    await this.ctx.tasks.eachSequential(entries, async (entry: Ro<LsEntry>): Promise<void> => {
      if (!ListingService.isRecursible(entry)) {
        return;
      }
      const requested: string = listingPath.requested === DOT
        ? `./${entry.name}`
        : path.join(listingPath.requested, entry.name);
      lines.push('', ...await this.collect({
        depth: listingPath.depth + SequenceIndexes.next,
        full: entry.full,
        requested,
        stats: entry.stats,
      }));
    });
    return lines;
  }

  /**
   * Sums allocated blocks over directory entries.
   *
   * @param entries The entries input.
   * @returns The resulting value.
   */
  private totalBlocks(entries: readonly Ro<LsEntry>[]): number {
    return entries.reduce(
      (sum: number, entry: Ro<LsEntry>): number => sum + this.numbers.toNumber(entry.stats.blocks),
      CollectionSizes.empty,
    );
  }
}
