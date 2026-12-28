import type { DfInput } from '@/tools/df/df-input.js';
import type { DfSizeFormatting } from '@/tools/df/df-size-formatting.js';
import type { DfTableFormatter } from '@/tools/df/df-table-formatter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import type { StatsFs } from 'node:fs';
import { ZERO } from '@/core/support/numbers/zero.js';

const HUNDRED = 100;
const TYPE_PREFIX = 'Type ';

/** Formats df headers and inode or space usage rows. */
export class DfRowFormatter implements DfTableFormatter {
  private readonly hundred: number = HUNDRED;

  private readonly sizeFormatter: DfSizeFormatting;

  private readonly typePrefix: string = TYPE_PREFIX;

  private readonly zero: number = ZERO;

  /** Creates a formatter with the shared size formatter. */
  public constructor(sizeFormatter: DfSizeFormatting) {
    this.sizeFormatter = sizeFormatter;
  }

  /** Formats the df header row for the requested columns. */
  public header(input: Ro<DfInput>): string {
    const prefix: string = input.printType ?? false ? this.typePrefix : '';
    if (input.inodes ?? false) {
      return `${prefix}Filesystem Inodes IUsed IFree IUse% Mounted on`;
    }
    return `${prefix}Filesystem Size Used Avail Use% Mounted on`;
  }

  /** Formats one df inode or space row. */
  public row(requested: string, stats: Ro<StatsFs>, input: Ro<DfInput>): string {
    const prefix: string = input.printType ?? false ? `${stats.type.toString(SIXTEEN)} ` : '';
    if (input.inodes ?? false) {
      return this.inodeRow(
        requested,
        stats,
        prefix,
      );
    }
    return this.spaceRow(
      requested,
      stats,
      prefix,
      input.human ?? false,
    );
  }

  /** Formats an inode usage row. */
  private inodeRow(requested: string, stats: Ro<StatsFs>, prefix: string): string {
    const used: number = stats.files - stats.ffree;
    const percent: number = this.percent(used, stats.files);
    return [
      `${prefix}${requested}`,
      String(stats.files),
      String(used),
      String(stats.ffree),
      `${String(percent)}%`,
      requested,
    ].join(' ');
  }

  /** Computes a rounded-up usage percentage, or zero for empty capacity. */
  private percent(used: number, total: number): number {
    if (total === this.zero) {
      return this.zero;
    }
    const ratio: number = used / total;
    return Math.ceil(ratio * this.hundred);
  }

  /** Formats a space usage row. */
  private spaceRow(requested: string, stats: Ro<StatsFs>, prefix: string, human: boolean): string {
    const total: number = stats.blocks * stats.bsize;
    const free: number = stats.bfree * stats.bsize;
    const available: number = stats.bavail * stats.bsize;
    const used: number = total - free;
    const percent: number = this.percent(used, total);
    return [
      `${prefix}${requested}`,
      this.sizeFormatter.format(total, human),
      this.sizeFormatter.format(used, human),
      this.sizeFormatter.format(available, human),
      `${String(percent)}%`,
      requested,
    ].join(' ');
  }
}
