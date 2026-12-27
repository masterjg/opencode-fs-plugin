import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { GrepInput } from './grep-input.js';
import type { GrepOptions } from './grep-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const FIXED_META: RegExp = /[.*+?^${}()|[\]\\]/gu;
const ESCAPE_REPLACEMENT = '\\$&';

/** Compiles grep patterns and derives shared resolved search options. */
export class BuildGrepOptions {
  private readonly errors: ErrorNormalizer = new ErrnoErrorNormalizer();

  private readonly fixedMeta: RegExp = FIXED_META;

  private readonly replacement: string = ESCAPE_REPLACEMENT;

  private readonly zero: number = ZERO;

  /** Builds regex and search options for one validated grep input. */
  public build(input: Ro<GrepInput>, showName: boolean): GrepOptions {
    const regex: RegExp = this.regex(input);
    return {
      after: input.after ?? input.context ?? this.zero,
      before: input.before ?? input.context ?? this.zero,
      input,
      maxCount: input.maxCount ?? input.limit,
      regex,
      showName,
      summary: (input.count ?? false)
        || (input.filesWithMatches ?? false)
        || (input.filesWithoutMatch ?? false),
    };
  }

  /** Compiles a regular expression turning syntax errors into FsError. */
  private compile(pattern: string, flags: string): RegExp {
    try {
      return new RegExp(pattern, flags);
    } catch (error: unknown) {
      throw new FsError(`Invalid pattern: ${this.errors.message(error)}`, 'invalid');
    }
  }

  /** Escapes regex metacharacters when fixed-string matching is enabled. */
  private escape(input: Ro<GrepInput>): string {
    if (input.fixed ?? false) {
      return input.pattern.replace(this.fixedMeta, this.replacement);
    }
    return input.pattern;
  }

  /** Builds the final regex from escaped and wrapped source. */
  private regex(input: Ro<GrepInput>): RegExp {
    let pattern: string = this.escape(input);
    if (input.word ?? false) {
      pattern = `\\b(?:${pattern})\\b`;
    }
    if (input.line ?? false) {
      pattern = `^(?:${pattern})$`;
    }
    const ignoreCase: string = (input.ignoreCase ?? false) ? 'i' : '';
    const onlyMatching: string = (input.onlyMatching ?? false) ? 'g' : '';
    return this.compile(pattern, `${ignoreCase}${onlyMatching}`);
  }
}
