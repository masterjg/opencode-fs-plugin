import type { FindInput } from './find-input.js';
import type { FindPatternBuilder } from './find-pattern-builder.js';
import type { FindPatterns } from './find-patterns.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import picomatch from 'picomatch';
import type { Ro } from '@/core/support/readonly/ro.js';

interface GlobOptions {
  readonly bash?: boolean;
  readonly dot: boolean;
  readonly nocase?: boolean;
}

type GlobMatcher = (value: string) => boolean;

/** Compiles find glob and regex predicates with GNU-like matching options. */
export class BuildFindPatterns implements FindPatternBuilder {
  private readonly absent: undefined = NO_VALUE;

  /** Compiles all configured glob and regex predicates. */
  public build(input: Ro<FindInput>): FindPatterns {
    return {
      fstype: input.fstype,
      fstypeCache: new Map<string, string>(),
      ilnameMatch: this.glob(input.ilname, { dot: true, nocase: true }),
      inameMatch: this.glob(input.iname, { dot: true, nocase: true }),
      iregex: this.regex(input.iregex, 'iu'),
      lnameMatch: this.glob(input.lname, { dot: true }),
      nameMatch: this.glob(input.name, { dot: true }),
      pathMatch: this.glob(input.pathPattern, { bash: true, dot: true }),
      regex: this.regex(input.regex, 'u'),
    };
  }

  /** Compiles an optional glob pattern. */
  private glob(pattern: string | undefined, options: GlobOptions): GlobMatcher | undefined {
    if (typeof pattern === 'undefined') {
      return this.absent;
    }
    return picomatch(pattern, { ...options });
  }

  /** Compiles an optional regular expression. */
  private regex(pattern: string | undefined, flags: string): RegExp | undefined {
    if (typeof pattern === 'undefined') {
      return this.absent;
    }
    return new RegExp(pattern, flags);
  }
}
