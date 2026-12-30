import type { Input as FindInput } from '@/tools/search/find/input.js';
import type { Patterns as FindPatterns } from '@/tools/search/find/patterns.js';
import { NO_VALUE } from '@/core/no-value.js';
import picomatch from 'picomatch';
import type { Ro } from '@/core/readonly/ro.js';

interface GlobOptions {
  readonly bash?: boolean;
  readonly dot: boolean;
  readonly nocase?: boolean;
}

type GlobMatcher = (value: string) => boolean;

/**
 * Compiles find glob and regex predicates with GNU-like matching options.
 */
export class BuildFindPatterns {
  private readonly absent: undefined = NO_VALUE;

  /**
   * Compiles all configured glob and regex predicates.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public build(input: Ro<FindInput>): FindPatterns {
    return {
      fstype: input.fstype,
      ilnameMatch: this.glob(input.ilname, {
        bash: true,
        dot: true,
        nocase: true,
      }),
      inameMatch: this.glob(input.iname, { dot: true, nocase: true }),
      iregex: this.regex(input.iregex, 'iu'),
      lnameMatch: this.glob(input.lname, { bash: true, dot: true }),
      nameMatch: this.glob(input.name, { dot: true }),
      pathMatch: this.glob(input.pathPattern, { bash: true, dot: true }),
      regex: this.regex(input.regex, 'u'),
    };
  }

  /**
   * Compiles an optional glob pattern.
   *
   * @param pattern The pattern input.
   * @param options The options input.
   * @returns The resulting value.
   */
  private glob(pattern: string | undefined, options: GlobOptions): GlobMatcher | undefined {
    if (typeof pattern === 'undefined') {
      return this.absent;
    }
    return picomatch(pattern, { ...options });
  }

  /**
   * Compiles an optional regular expression.
   *
   * @param pattern The pattern input.
   * @param flags The flags input.
   * @returns The resulting value.
   */
  private regex(pattern: string | undefined, flags: string): RegExp | undefined {
    if (typeof pattern === 'undefined') {
      return this.absent;
    }
    return new RegExp(pattern, flags);
  }
}
