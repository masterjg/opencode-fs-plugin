import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Input as GrepInput } from '@/tools/search/grep/input.js';
import { NO_VALUE } from '@/core/no-value.js';
import picomatch from 'picomatch';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Builds include and exclude predicates for grep candidate files.
 */
export class PathFilter {
  private readonly emptyPatternCount: number = CollectionSizes.empty;

  /**
   * Builds the include/exclude glob predicate for candidate files.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public build(input: Ro<GrepInput>): (file: string) => boolean {
    const include: picomatch.Matcher | undefined = this.patternMatcher(input.include);
    const exclude: picomatch.Matcher | undefined = this.patternMatcher(input.exclude);
    return (file: string): boolean => {
      const included: boolean = typeof include === 'undefined' || include(file);
      const excluded: boolean = typeof exclude !== 'undefined' && exclude(file);
      return included && !excluded;
    };
  }

  /**
   * Compiles optional glob patterns into a basename matcher.
   *
   * @param patterns The patterns input.
   * @returns The resulting value.
   */
  private patternMatcher(patterns: readonly string[] | undefined): picomatch.Matcher | undefined {
    if (typeof patterns === 'undefined' || patterns.length === this.emptyPatternCount) {
      return NO_VALUE;
    }
    return picomatch([...patterns], { basename: true, dot: true });
  }
}
