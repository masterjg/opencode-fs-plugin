import * as path from 'node:path';
import type { FileTypeStats } from '@/core/fs/paths/file-type-stats.js';
import type { FindNameMatching } from './find-name-matching.js';
import type { FindPatterns } from './find-patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const ALLOW_ALL = true;

type GlobMatcher = (value: string) => boolean;

/** Matches entry basenames, full paths, regexes, and symlink targets. */
export class MatchFindName implements FindNameMatching {
  private readonly allowAll: boolean = ALLOW_ALL;

  private readonly runtime: Ro<Runtime>;

  /** Creates a name matcher using the supplied runtime. */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  /** Matches filename and full-path patterns for one entry path. */
  public matches(full: string, patterns: Ro<FindPatterns>): boolean {
    const base: string = path.basename(full);
    return this.baseMatches(base, patterns) && this.pathMatches(full, patterns);
  }

  /** Matches symlink-target globs against the link target. */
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

  /** Matches basename name and iname globs. */
  private baseMatches(base: string, patterns: Ro<FindPatterns>): boolean {
    return this.optionMatches(patterns.nameMatch, base)
      && this.optionMatches(patterns.inameMatch, base);
  }

  /** Applies one optional glob matcher. */
  private optionMatches(matcher: GlobMatcher | undefined, value: string): boolean {
    if (typeof matcher === 'undefined') {
      return this.allowAll;
    }
    return matcher(value);
  }

  /** Matches path glob and regular expressions. */
  private pathMatches(full: string, patterns: Ro<FindPatterns>): boolean {
    return this.optionMatches(patterns.pathMatch, full)
      && this.regexMatches(patterns.regex, full)
      && this.regexMatches(patterns.iregex, full);
  }

  /** Applies one optional regular expressions to a path. */
  private regexMatches(regex: Ro<RegExp> | undefined, value: string): boolean {
    if (typeof regex === 'undefined') {
      return this.allowAll;
    }
    return regex.test(value);
  }

  /** Reads the symlink target or returns an empty string on failure. */
  private async targetOf(full: string): Promise<string> {
    try {
      return await this.runtime.fs.readlink(full);
    } catch {
      return '';
    }
  }
}
