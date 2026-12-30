
import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import type { Ro } from '@/core/readonly/ro.js';

const HEADER = 'TARGET SOURCE FSTYPE OPTIONS';

const SEPARATOR = ' ';

/**
 * Formats mount entries as findmnt display rows.
 */
export class TableFormatter {
  private readonly headerLine: string = HEADER;

  private readonly separator: string = SEPARATOR;

  /**
   * Formats one mount entry as a findmnt row.
   *
   * @param row The row input.
   * @returns The resulting value.
   */
  public format(row: Ro<MountInfo>): string {
    return [
      row.target,
      row.source,
      row.fsType,
      row.options,
    ].join(this.separator);
  }

  /**
   * Returns the findmnt header line.
   *
   * @returns The resulting value.
   */
  public header(): string {
    return this.headerLine;
  }
}
