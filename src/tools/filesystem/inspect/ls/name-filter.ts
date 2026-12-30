import type { Options as LsOptions } from '@/tools/filesystem/inspect/ls/options.js';
import { NO_VALUE } from '@/core/no-value.js';
import picomatch from 'picomatch';
import type { Ro } from '@/core/readonly/ro.js';

type NameMatcher = picomatch.Matcher;

const ABSENT_MATCH = false;

const DOT = '.';

const DOT_DOT = '..';

const MATCH_OPTIONS: { readonly dot: boolean } = { dot: true };

/**
 * Filters directory entry names using ls visibility, hide, and ignore rules.
 */
export class NameFilter {
  private readonly absentMatch: boolean = ABSENT_MATCH;

  private readonly currentDirectory: string = DOT;

  private readonly matcherOptions: { readonly dot: boolean } = MATCH_OPTIONS;

  private readonly parentDirectory: string = DOT_DOT;

  /**
   * Returns visible names after dot visibility and pattern filtering.
   *
   * @param names The names input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public filter(names: readonly string[], options: Ro<LsOptions>): string[] {
    const visible: string[] = this.visibleNames(names, options);
    const hidden: readonly NameMatcher[] | undefined = this.matchers(options.hide);
    const ignored: readonly NameMatcher[] | undefined = this.matchers(options.ignore);
    return visible.filter(
      (name: string): boolean => !this.matches(hidden, name) && !this.matches(ignored, name),
    );
  }

  /**
   * Compiles glob patterns into dot-aware matchers.
   *
   * @param patterns The patterns input.
   * @returns The resulting value.
   */
  private matchers(patterns: readonly string[] | undefined): readonly NameMatcher[] | undefined {
    if (typeof patterns === 'undefined') {
      return NO_VALUE;
    }
    return patterns.map((pattern: string): NameMatcher => picomatch(pattern, this.matcherOptions));
  }

  /**
   * Reports whether any pattern matcher accepts the name.
   *
   * @param matchers The matchers input.
   * @param name The name input.
   * @returns The resulting value.
   */
  private matches(matchers: readonly NameMatcher[] | undefined, name: string): boolean {
    return matchers?.some((match: NameMatcher): boolean => match(name)) ?? this.absentMatch;
  }

  /**
   * Selects default, almost-all, or all visible directory names.
   *
   * @param names The names input.
   * @param options The options input.
   * @returns The resulting value.
   */
  private visibleNames(names: readonly string[], options: Ro<LsOptions>): string[] {
    if (options.all ?? false) {
      return [
        this.currentDirectory,
        this.parentDirectory,
        ...names,
      ];
    }
    if (options.almostAll ?? false) {
      return [...names];
    }
    return names.filter((name: string): boolean => !name.startsWith(this.currentDirectory));
  }
}
