import { LongEntryFormatter } from '@/tools/filesystem/inspect/ls/entry/long-entry-formatter.js';
import type { Entry as LsEntry } from '@/tools/filesystem/inspect/ls/entry/entry.js';
import { NameClassifier as LsNameClassifier } from '@/tools/filesystem/inspect/ls/name-classifier.js';
import type { Options as LsOptions } from '@/tools/filesystem/inspect/ls/options.js';
import { OwnerFormatter as LsOwnerFormatter } from '@/tools/filesystem/inspect/ls/owner-formatter.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

/**
 * Formats ls entries in short or long form with classified names and owner columns.
 */
export class Formatter {
  private readonly classifier: LsNameClassifier = new LsNameClassifier();

  private readonly long: LongEntryFormatter;

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  private readonly owner: LsOwnerFormatter;

  /**
   * Creates a formatter backed by the runtime.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    const text: UnicodeTextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());
    this.owner = new LsOwnerFormatter(
      new PasswdGroupIdentityResolver(runtime),
      this.numbers,
      text,
    );
    this.long = new LongEntryFormatter(
      runtime,
      this.numbers,
      this.owner,
      text,
    );
  }

  /**
   * Reads an optional boolean flag with a false default.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static flag(value: boolean | undefined): boolean {
    return value ?? false;
  }

  /**
   * Reports whether a directory slash must be appended.
   *
   * @param entry The entry input.
   * @param options The options input.
   * @param classified The classified input.
   * @returns The resulting value.
   */
  private static needsSlash(entry: Ro<LsEntry>, options: Ro<LsOptions>, classified: string): boolean {
    return (options.slash ?? false) && entry.stats.isDirectory() && !classified.endsWith('/');
  }

  /**
   * Applies optional C-style name quoting.
   *
   * @param entry The entry input.
   * @param options The options input.
   * @returns The resulting value.
   */
  private static quotedName(entry: Ro<LsEntry>, options: Ro<LsOptions>): string {
    if (options.quote ?? false) {
      return JSON.stringify(entry.name);
    }
    return entry.name;
  }

  /**
   * Reports whether the short single-line format applies.
   *
   * @param options The options input.
   * @returns The resulting value.
   */
  private static simpleFormat(options: Ro<LsOptions>): boolean {
    return !Formatter.flag(options.long)
      && !Formatter.flag(options.numericIds)
      && !Formatter.flag(options.noOwner)
      && !Formatter.flag(options.noGroup);
  }

  /**
   * Formats one entry in short or long form.
   *
   * @param entry The entry input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async format(entry: Ro<LsEntry>, options: Ro<LsOptions>): Promise<string> {
    const name: string = this.displayName(entry, options);
    if (Formatter.simpleFormat(options)) {
      return `${this.inlinePrefix(entry, options)}${name}`;
    }
    return await this.long.format(
      entry,
      options,
      name,
    );
  }

  /**
   * Formats entries concurrently while preserving input order.
   *
   * @param ctx The ctx input.
   * @param entries The entries input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async formatAll(
    ctx: Ro<RunContext>,
    entries: readonly Ro<LsEntry>[],
    options: Ro<LsOptions>,
  ): Promise<string[]> {
    return await ctx.tasks.map({
      items: entries,

      /**
       * Handles the mapper operation.
       *
       * @param entry The entry input.
       * @returns The resulting value.
       */
      mapper: async (entry: Ro<LsEntry>): Promise<string> => await this.format(entry, options),
      signal: ctx.signal,
    });
  }

  /**
   * Builds the displayed name with classification, quoting, and slashes.
   *
   * @param entry The entry input.
   * @param options The options input.
   * @returns The resulting value.
   */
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

  /**
   * Builds the short-format inode and block prefix.
   *
   * @param entry The entry input.
   * @param options The options input.
   * @returns The resulting value.
   */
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
}
