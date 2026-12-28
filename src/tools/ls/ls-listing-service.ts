import * as path from 'node:path';
import type { LsEntry } from './ls-entry.js';
import { LsEntryFormatter } from './ls-entry-formatter.js';
import { LsEntryReader } from './ls-entry-reader.js';
import type { LsInput } from './ls-input.js';
import type { LsListingPath } from './ls-listing-path.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';
import { ZERO } from '@/core/support/numbers/zero.js';

const DOT = '.';
const DOT_DOT = '..';

/** Lists one resolved ls target and recurses into its subdirectories. */
export class LsListingService {
  private readonly ctx: Ro<RunContext>;

  private readonly formatter: LsEntryFormatter;

  private readonly input: Ro<LsInput>;

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  private readonly reader: LsEntryReader;

  /** Creates a per-call listing service for one run context and input. */
  public constructor(ctx: Ro<RunContext>, input: Ro<LsInput>) {
    this.ctx = ctx;
    this.input = input;
    this.formatter = new LsEntryFormatter(ctx.runtime);
    this.reader = new LsEntryReader(ctx.runtime);
  }

  /** Reports whether a listed entry should be traversed recursively. */
  private static isRecursible(entry: Ro<LsEntry>): boolean {
    if (entry.name === DOT || entry.name === DOT_DOT) {
      return false;
    }
    return entry.stats.isDirectory();
  }

  /** Lists one resolved target as newline-joined output lines. */
  public async listTarget(target: Ro<ResolvedTarget>): Promise<string> {
    const stats: Stats = await this.ctx.sandbox.lstat(target.full, target.requested);
    const lines: string[] = await this.collect({
      depth: ZERO,
      full: target.full,
      requested: target.requested,
      stats,
    });
    return lines.join('\n');
  }

  /** Collects lines for a directory listing or a single entry. */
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

  /** Renders one directory's header, total, entries, and recursion. */
  private async directoryLines(listingPath: Ro<LsListingPath>): Promise<string[]> {
    const lines: string[] = [];
    if ((this.input.recursive ?? false) && listingPath.depth > ZERO) {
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

  /** Recursively renders subdirectory sections in entry order. */
  private async recursiveLines(
    entries: readonly Ro<LsEntry>[],
    listingPath: Ro<LsListingPath>,
  ): Promise<string[]> {
    if (!(this.input.recursive ?? false)) {
      return [];
    }
    const lines: string[] = [];
    await this.ctx.tasks.eachSequential(entries, async (entry: Ro<LsEntry>): Promise<void> => {
      if (!LsListingService.isRecursible(entry)) {
        return;
      }
      const label: string = listingPath.requested === DOT
        ? entry.name
        : `${listingPath.requested}/${entry.name}`;
      lines.push('', `${label}:`);
      lines.push(...await this.collect({
        depth: listingPath.depth + ONE,
        full: entry.full,
        requested: path.join(listingPath.requested, entry.name),
        stats: entry.stats,
      }));
    });
    return lines;
  }

  /** Sums allocated blocks over directory entries. */
  private totalBlocks(entries: readonly Ro<LsEntry>[]): number {
    return entries.reduce(
      (sum: number, entry: Ro<LsEntry>): number => sum + this.numbers.toNumber(entry.stats.blocks),
      ZERO,
    );
  }
}
