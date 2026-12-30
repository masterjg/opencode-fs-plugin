import type { Entry as LsEntry } from '@/tools/filesystem/inspect/ls/entry/entry.js';
import type { Options as LsOptions } from '@/tools/filesystem/inspect/ls/options.js';
import type { OwnerFormatter as LsOwnerFormatter } from '@/tools/filesystem/inspect/ls/owner-formatter.js';
import { TimeFormatter as LsTimeFormatter } from '@/tools/filesystem/inspect/ls/time-formatter.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { StatModeStringFormatter } from '@/core/fs/paths/metadata/stat-mode-string-formatter.js';
import type { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const LINK_COUNT_WIDTH = 2;

const SIZE_COLUMN_WIDTH = 8;

/**
 * Formats ls entries as long listing rows with mode, owner, size, and time columns.
 */
export class LongEntryFormatter {
  private readonly linkCountWidth: number = LINK_COUNT_WIDTH;

  private readonly modeFormatter: StatModeStringFormatter;

  private readonly numbers: NumericStatConverter;

  private readonly owner: Ro<LsOwnerFormatter>;

  private readonly sizeColumnWidth: number = SIZE_COLUMN_WIDTH;

  private readonly text: Ro<UnicodeTextUtilities>;

  private readonly time: LsTimeFormatter = new LsTimeFormatter();

  /**
   * Creates a long entry formatter backed by the runtime.
   *
   * @param runtime The runtime input.
   * @param numbers The numbers input.
   * @param owner The owner input.
   * @param text The text input.
   */
  public constructor(
    runtime: Ro<Runtime>,
    numbers: NumericStatConverter,
    owner: Ro<LsOwnerFormatter>,
    text: Ro<UnicodeTextUtilities>,
  ) {
    this.modeFormatter = new StatModeStringFormatter(
      new PosixFileModeCodec(runtime),
      numbers,
    );
    this.numbers = numbers;
    this.owner = owner;
    this.text = text;
  }

  /**
   * Renders the symlink target suffix when known.
   *
   * @param entry The entry input.
   * @returns The resulting value.
   */
  private static linkSuffix(entry: Ro<LsEntry>): string {
    if (typeof entry.link === 'undefined') {
      return '';
    }
    return ` -> ${entry.link}`;
  }

  /**
   * Formats one entry as a long listing row.
   *
   * @param entry The entry input.
   * @param options The options input.
   * @param name The name input.
   * @returns The resulting value.
   */
  public async format(entry: Ro<LsEntry>, options: Ro<LsOptions>, name: string): Promise<string> {
    const parts: string[] = this.optionalColumns(entry, options);
    parts.push(
      this.modeFormatter.format(entry.stats),
      String(this.numbers.toNumber(entry.stats.nlink)).padStart(this.linkCountWidth),
    );
    parts.push(...await this.owner.columns(entry.stats, options));
    parts.push(
      this.displaySize(entry, options).padStart(this.sizeColumnWidth),
      this.time.format(entry.stats.mtime, options),
    );
    return `${parts.join(' ')} ${name}${LongEntryFormatter.linkSuffix(entry)}`;
  }

  /**
   * Formats the entry size column.
   *
   * @param entry The entry input.
   * @param options The options input.
   * @returns The resulting value.
   */
  private displaySize(entry: Ro<LsEntry>, options: Ro<LsOptions>): string {
    if (options.human ?? false) {
      return this.text.humanSize(this.numbers.toNumber(entry.stats.size));
    }
    return String(this.numbers.toNumber(entry.stats.size));
  }

  /**
   * Builds the optional block-count and inode long columns.
   *
   * @param entry The entry input.
   * @param options The options input.
   * @returns The resulting value.
   */
  private optionalColumns(entry: Ro<LsEntry>, options: Ro<LsOptions>): string[] {
    const columns: string[] = [];
    if (options.size ?? false) {
      columns.push(this.owner.blockSize(entry.stats, options));
    }
    if (options.inode ?? false) {
      columns.push(String(this.numbers.toNumber(entry.stats.ino)));
    }
    return columns;
  }
}
