import { ErrorNormalizingService } from '@/core/support/errors/error-normalizing-service.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { PatternCompiling } from '../../core/support/regex/pattern-compiling.js';

const INVALID_MESSAGE = 'Invalid pattern: ';

/** Compiles patterns while mapping syntax failures to invalid FsErrors. */
export class ValidatedPatternCompiler extends ErrorNormalizingService implements PatternCompiling {
  /** Compiles pattern source and flags, rejecting malformed expressions. */
  public compile(pattern: string, flags: string): RegExp {
    try {
      return new RegExp(pattern, flags);
    } catch (error: unknown) {
      throw new FsError(`${INVALID_MESSAGE}${this.errors.message(error)}`, 'invalid');
    }
  }
}
