import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Input as GrepInput } from '@/tools/search/grep/input.js';
import type { Options as GrepOptions } from '@/tools/search/grep/options.js';
import type { Ro } from '@/core/readonly/ro.js';
import { ValidatedPatternCompiler } from '@/tools/search/grep/criteria/validated-pattern-compiler.js';

const EMPTY = '';

const FIXED_META: RegExp = /[.*+?^${}()|[\]\\]/gu;

const ESCAPE_REPLACEMENT = '\\$&';

const FLAG_FALSE = false;

const LINE_PREFIX = '^(?:';

const LINE_SUFFIX = ')$';

const WORD_PREFIX = '\\b(?:';

const WORD_SUFFIX = ')\\b';

interface GrepBounds {
  readonly after: number;
  readonly before: number;
}

/**
 * Compiles grep patterns and derives shared resolved search options.
 */
export class BuildGrepOptions {
  private readonly compiler: ValidatedPatternCompiler = new ValidatedPatternCompiler();

  private readonly empty: string = EMPTY;

  private readonly emptyContext: number = CollectionSizes.empty;

  private readonly falseFlag: boolean = FLAG_FALSE;

  private readonly fixedMeta: RegExp = FIXED_META;

  private readonly linePrefix: string = LINE_PREFIX;

  private readonly lineSuffix: string = LINE_SUFFIX;

  private readonly replacement: string = ESCAPE_REPLACEMENT;

  private readonly wordPrefix: string = WORD_PREFIX;

  private readonly wordSuffix: string = WORD_SUFFIX;

  /**
   * Builds regex and search options for one validated grep input.
   *
   * @param input The input argument.
   * @param showName The show name input.
   * @returns The resulting value.
   */
  public build(input: Ro<GrepInput>, showName: boolean): GrepOptions {
    const regex: RegExp = this.regex(input);
    return {
      ...this.bounds(input),
      input,
      maxCount: input.maxCount ?? input.limit,
      regex,
      showName,
      summary: this.summary(input),
    };
  }

  /**
   * Computes before and after context counts.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private bounds(input: Ro<GrepInput>): GrepBounds {
    const context: number = input.context ?? this.emptyContext;
    return {
      after: input.after ?? context,
      before: input.before ?? context,
    };
  }

  /**
   * Escapes regex metacharacters when fixed-string matching is enabled.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private escape(input: Ro<GrepInput>): string {
    if (input.fixed ?? false) {
      return input.pattern.replace(this.fixedMeta, this.replacement);
    }
    return input.pattern;
  }

  /**
   * Builds regex flags from grep options.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private flags(input: Ro<GrepInput>): string {
    return `${this.letter(input.ignoreCase, 'i')}${this.letter(input.onlyMatching, 'g')}`;
  }

  /**
   * Returns one flag character when enabled.
   *
   * @param enabled The enabled input.
   * @param character The character input.
   * @returns The resulting value.
   */
  private letter(enabled: boolean | undefined, character: string): string {
    return enabled ?? this.falseFlag ? character : this.empty;
  }

  /**
   * Builds the final regex from escaped and wrapped source.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private regex(input: Ro<GrepInput>): RegExp {
    const escaped: string = this.escape(input);
    const worded: string = this.wrapPattern(
      escaped,
      input.word,
      this.wordPrefix,
      this.wordSuffix,
    );
    return this.compiler.compile(
      this.wrapPattern(
        worded,
        input.line,
        this.linePrefix,
        this.lineSuffix,
      ),
      this.flags(input),
    );
  }

  /**
   * Computes whether grep output is summary-only.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private summary(input: Ro<GrepInput>): boolean {
    return (input.count ?? this.falseFlag)
      || (input.filesWithMatches ?? this.falseFlag)
      || (input.filesWithoutMatch ?? this.falseFlag);
  }

  /**
   * Wraps a pattern with prefix and suffix when the flag is enabled.
   *
   * @param pattern The pattern input.
   * @param enabled The enabled input.
   * @param prefix The prefix input.
   * @param suffix The suffix input.
   * @returns The resulting value.
   */
  private wrapPattern(
    pattern: string,
    enabled: boolean | undefined,
    prefix: string,
    suffix: string,
  ): string {
    return enabled ?? this.falseFlag ? `${prefix}${pattern}${suffix}` : pattern;
  }
}
