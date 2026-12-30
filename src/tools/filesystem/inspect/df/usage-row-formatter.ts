import { CollectionSizes } from '@/core/collection-sizes.js';
import type { SizeFormatter as DfSizeFormatter } from '@/tools/filesystem/inspect/df/size-formatter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { StatsFs } from 'node:fs';

const PERCENT_RATIO_SCALE = 100;

/**
 * Formats df inode and space usage rows with percentage calculations.
 */
export class UsageRowFormatter {
  private readonly percentRatioScale: number = PERCENT_RATIO_SCALE;

  private readonly sizeFormatter: Ro<DfSizeFormatter>;

  /**
   * Creates a usage row formatter with the shared size formatter.
   *
   * @param sizeFormatter The size formatter input.
   */
  public constructor(sizeFormatter: Ro<DfSizeFormatter>) {
    this.sizeFormatter = sizeFormatter;
  }

  /**
   * Formats an inode usage row.
   *
   * @param columns The columns input.
   * @param mountPoint The mount point input.
   * @param stats The stats input.
   * @returns The resulting value.
   */
  public inodeRow(
    columns: readonly string[],
    mountPoint: string,
    stats: Ro<StatsFs>,
  ): string {
    const used: number = stats.files - stats.ffree;
    const percent: number = this.percent(used, stats.files);
    return [
      ...columns,
      String(stats.files),
      String(used),
      String(stats.ffree),
      `${String(percent)}%`,
      mountPoint,
    ].join(' ');
  }

  /**
   * Formats a space usage row.
   *
   * @param columns The columns input.
   * @param mountPoint The mount point input.
   * @param stats The stats input.
   * @param human The human input.
   * @returns The resulting value.
   */
  public spaceRow(
    columns: readonly string[],
    mountPoint: string,
    stats: Ro<StatsFs>,
    human: boolean,
  ): string {
    const total: number = stats.blocks * stats.bsize;
    const free: number = stats.bfree * stats.bsize;
    const available: number = stats.bavail * stats.bsize;
    const used: number = total - free;
    const percent: number = this.percent(used, total);
    return [
      ...columns,
      this.sizeFormatter.format(total, human),
      this.sizeFormatter.format(used, human),
      this.sizeFormatter.format(available, human),
      `${String(percent)}%`,
      mountPoint,
    ].join(' ');
  }

  /**
   * Computes a rounded-up usage percentage, or zero for empty capacity.
   *
   * @param used The used input.
   * @param total The total input.
   * @returns The resulting value.
   */
  private percent(used: number, total: number): number {
    if (total === CollectionSizes.empty) {
      return CollectionSizes.empty;
    }
    const ratio: number = used / total;
    return Math.ceil(ratio * this.percentRatioScale);
  }
}
