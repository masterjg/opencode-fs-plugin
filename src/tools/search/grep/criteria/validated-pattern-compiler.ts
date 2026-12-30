import { NormalizingService as ErrorNormalizingService } from '@/core/errors/normalizing-service.js';
import { FsError } from '@/core/errors/fs-error.js';

const INVALID_MESSAGE = 'Invalid pattern: ';

/**
 * Compiles patterns while mapping syntax failures to invalid FsErrors.
 */
export class ValidatedPatternCompiler extends ErrorNormalizingService {
  /**
   * Compiles pattern source and flags, rejecting malformed expressions.
   *
   * @param pattern The pattern input.
   * @param flags The flags input.
   * @returns The resulting value.
   */
  public compile(pattern: string, flags: string): RegExp {
    try {
      return new RegExp(pattern, flags);
    } catch (error: unknown) {
      throw new FsError(`${INVALID_MESSAGE}${this.errors.message(error)}`, 'invalid');
    }
  }
}
