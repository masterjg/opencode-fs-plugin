import type { LsOptions } from './ls-options.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import picomatch from 'picomatch';
import type { Ro } from '@/core/support/readonly/ro.js';

const DOT = '.';
const DOT_DOT = '..';
type NameMatcher = picomatch.Matcher;

/** Filters directory entry names using ls visibility, hide, and ignore rules. */
export class LsNameFilter {
  /** Returns visible names after dot visibility and pattern filtering. */
  public filter(names: readonly string[], options: Ro<LsOptions>): string[] {
    const visible: string[] = this.visibleNames(names, options);
    const hidden: readonly NameMatcher[] | undefined = this.matchers(options.hide);
    const ignored: readonly NameMatcher[] | undefined = this.matchers(options.ignore);
    return visible.filter(
      (name: string): boolean => !this.matches(hidden, name) && !this.matches(ignored, name),
    );
  }

  /** Compiles glob patterns into dot-aware matchers. */
  private matchers(patterns: readonly string[] | undefined): readonly NameMatcher[] | undefined {
    if (typeof patterns === 'undefined') {
      return NO_VALUE;
    }
    return patterns.map((pattern: string): NameMatcher => picomatch(pattern, { dot: true }));
  }

  /** Reports whether any pattern matcher accepts the name. */
  private matches(matchers: readonly NameMatcher[] | undefined, name: string): boolean {
    return matchers?.some((match: NameMatcher): boolean => match(name)) ?? false;
  }

  /** Selects default, almost-all, or all visible directory names. */
  private visibleNames(names: readonly string[], options: Ro<LsOptions>): string[] {
    if (options.all ?? false) {
      return [
        DOT,
        DOT_DOT,
        ...names,
      ];
    }
    if (options.almostAll ?? false) {
      return [...names];
    }
    return names.filter((name: string): boolean => !name.startsWith(DOT));
  }
}
