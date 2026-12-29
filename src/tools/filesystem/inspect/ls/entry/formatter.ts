import type { Entry as LsEntry } from '@/tools/filesystem/inspect/ls/entry/entry.js';
import { NameClassifier as LsNameClassifier } from '@/tools/filesystem/inspect/ls/name-classifier.js';
import type { Options as LsOptions } from '@/tools/filesystem/inspect/ls/options.js';
import { OwnerFormatter as LsOwnerFormatter } from '@/tools/filesystem/inspect/ls/owner-formatter.js';
import { TimeFormatter as LsTimeFormatter } from '@/tools/filesystem/inspect/ls/time-formatter.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { StatModeStringFormatter } from '@/core/fs/paths/metadata/stat-mode-string-formatter.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const LINK_COUNT_WIDTH = 2;

const SIZE_COLUMN_WIDTH = 8;

/** Formats ls entries in short or long form with classified names and owner columns. */
export class Formatter {
  private readonly classifier: LsNameClassifier = new LsNameClassifier();

  private readonly modeFormatter: StatModeStringFormatter;

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  private readonly owner: LsOwnerFormatter;

  private readonly text: UnicodeTextUtilities;

  private readonly time: LsTimeFormatter = new LsTimeFormatter();

  /** Creates a formatter backed by the runtime. */
  public constructor(runtime: Ro<Runtime>) {
    const codec: PosixFileModeCodec = new PosixFileModeCodec(runtime);

    const text: UnicodeTextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());
    this.modeFormatter = new StatModeStringFormatter(codec, this.numbers);
    this.owner = new LsOwnerFormatter(
      new PasswdGroupIdentityResolver(runtime),
      this.numbers,
      text,
    );
    this.text = text;
  }

  /** Reads an optional boolean flag with a false default. */
  private static flag(value: boolean | undefined): boolean {
    return value ?? false;
  }

  /** Renders the symlink target suffix when known. */
  private static linkSuffix(entry: Ro<LsEntry>): string {
    if (typeof entry.link === 'undefined') {
      return '';
    }
    return ` -> ${entry.link}`;
  }

  /** Reports whether a directory slash must be appended. */
  private static needsSlash(entry: Ro<LsEntry>, options: Ro<LsOptions>, classified: string): boolean {
    return (options.slash ?? false) && entry.stats.isDirectory() && !classified.endsWith('/');
  }

  /** Applies optional C-style name quoting. */
  private static quotedName(entry: Ro<LsEntry>, options: Ro<LsOptions>): string {
    if (options.quote ?? false) {
      return JSON.stringify(entry.name);
    }
    return entry.name;
  }

  /** Reports whether the short single-line format applies. */
  private static simpleFormat(options: Ro<LsOptions>): boolean {
    return !Formatter.flag(options.long)
      && !Formatter.flag(options.numericIds)
      && !Formatter.flag(options.noOwner)
      && !Formatter.flag(options.noGroup);
  }

  /** Formats one entry in short or long form. */
  public async format(entry: Ro<LsEntry>, options: Ro<LsOptions>): Promise<string> {
    const name: string = this.displayName(entry, options);
    if (Formatter.simpleFormat(options)) {
      return `${this.inlinePrefix(entry, options)}${name}`;
    }
    return await this.longEntry(
      entry,
      options,
      name,
    );
  }

  /** Formats entries concurrently while preserving input order. */
  public async formatAll(
    ctx: Ro<RunContext>,
    entries: readonly Ro<LsEntry>[],
    options: Ro<LsOptions>,
  ): Promise<string[]> {
    return await ctx.tasks.map({
      items: entries,
      mapper: async (entry: Ro<LsEntry>): Promise<string> => await this.format(entry, options),
      signal: ctx.signal,
    });
  }

  /** Builds the displayed name with classification, quoting, and slashes. */
  private displayName(entry: Ro<LsEntry>, options: Ro<LsOptions>): string {
    const classified: string = this.classifier.classify(
      Formatter.quotedName(entry, options),
      entry.stats,
      options.classify ?? false,
    );
    if (Formatter.needsSlash(
      entry,
      options,
      classified,
    )) {
      return `${classified}/`;
    }
    return classified;
  }

  /** Formats the entry size column. */
  private displaySize(entry: Ro<LsEntry>, options: Ro<LsOptions>): string {
    if (options.human ?? false) {
      return this.text.humanSize(this.numbers.toNumber(entry.stats.size));
    }
    return String(this.numbers.toNumber(entry.stats.size));
  }

  /** Builds the short-format inode and block prefix. */
  private inlinePrefix(entry: Ro<LsEntry>, options: Ro<LsOptions>): string {
    let prefix = '';
    if (options.inode ?? false) {
      prefix += `${String(this.numbers.toNumber(entry.stats.ino))} `;
    }
    if (options.size ?? false) {
      prefix += `${this.owner.blockSize(entry.stats, options)} `;
    }
    return prefix;
  }

  /** Formats one entry as a long listing row. */
  private async longEntry(entry: Ro<LsEntry>, options: Ro<LsOptions>, name: string): Promise<string> {
    const parts: string[] = this.optionalColumns(entry, options);
    parts.push(
      this.modeFormatter.format(entry.stats),
      String(this.numbers.toNumber(entry.stats.nlink)).padStart(LINK_COUNT_WIDTH),
    );
    parts.push(...await this.owner.columns(entry.stats, options));
    parts.push(
      this.displaySize(entry, options).padStart(SIZE_COLUMN_WIDTH),
      this.time.format(entry.stats.mtime, options),
    );
    return `${parts.join(' ')} ${name}${Formatter.linkSuffix(entry)}`;
  }

  /** Builds the optional block-count and inode long columns. */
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
