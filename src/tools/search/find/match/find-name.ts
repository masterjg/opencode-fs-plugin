import * as path from 'node:path';
import type { FileTypeStats } from '@/core/fs/paths/metadata/file-type-stats.js';
import type { Patterns as FindPatterns } from '@/tools/search/find/patterns.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const ALLOW_ALL = true;

type GlobMatcher = (value: string) => boolean;

/**
 * Matches entry basenames, full paths, regexes, and symlink targets.
 */
export class FindName {
  private readonly allowAll: boolean = ALLOW_ALL;

  private readonly runtime: Ro<Runtime>;

  /**
   * Creates a name matcher using the supplied runtime.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  /**
   * Matches filename and full-path patterns for one entry path.
   *
   * @param full The full input.
   * @param patterns The patterns input.
   * @returns The resulting value.
   */
  public matches(full: string, patterns: Ro<FindPatterns>): boolean {
    const base: string = path.basename(full);
    return this.baseMatches(base, patterns) && this.pathMatches(full, patterns);
  }

  /**
   * Matches symlink-target globs against the link target.
   *
   * @param full The full input.
   * @param stats The stats input.
   * @param patterns The patterns input.
   * @returns The resulting value.
   */
  public async targetMatches(
    full: string,
    stats: Ro<FileTypeStats>,
    patterns: Ro<FindPatterns>,
  ): Promise<boolean> {
    const matchers: readonly (GlobMatcher | undefined)[] = [
      patterns.lnameMatch,
      patterns.ilnameMatch,
    ];
    if (matchers.every((matcher: GlobMatcher | undefined): boolean => typeof matcher === 'undefined')) {
      return true;
    }
    if (!stats.isSymbolicLink()) {
      return false;
    }
    const target: string = await this.targetOf(full);
    return matchers.every(
      (matcher: GlobMatcher | undefined): boolean => typeof matcher === 'undefined' || matcher(target),
    );
  }

  /**
   * Matches basename name and iname globs.
   *
   * @param base The base input.
   * @param patterns The patterns input.
   * @returns The resulting value.
   */
  private baseMatches(base: string, patterns: Ro<FindPatterns>): boolean {
    return this.optionMatches(patterns.nameMatch, base)
      && this.optionMatches(patterns.inameMatch, base);
  }

  /**
   * Applies one optional glob matcher.
   *
   * @param matcher The matcher input.
   * @param value The value input.
   * @returns The resulting value.
   */
  private optionMatches(matcher: GlobMatcher | undefined, value: string): boolean {
    if (typeof matcher === 'undefined') {
      return this.allowAll;
    }
    return matcher(value);
  }

  /**
   * Matches path glob and regular expressions.
   *
   * @param full The full input.
   * @param patterns The patterns input.
   * @returns The resulting value.
   */
  private pathMatches(full: string, patterns: Ro<FindPatterns>): boolean {
    return this.optionMatches(patterns.pathMatch, full)
      && this.regexMatches(patterns.regex, full)
      && this.regexMatches(patterns.iregex, full);
  }

  /**
   * Applies one optional regular expressions to a path.
   *
   * @param regex The regex input.
   * @param value The value input.
   * @returns The resulting value.
   */
  private regexMatches(regex: Ro<RegExp> | undefined, value: string): boolean {
    if (typeof regex === 'undefined') {
      return this.allowAll;
    }
    return regex.test(value);
  }

  /**
   * Reads the symlink target or returns an empty string on failure.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  private async targetOf(full: string): Promise<string> {
    try {
      return await this.runtime.fs.readlink(full);
    } catch {
      return '';
    }
  }
}
