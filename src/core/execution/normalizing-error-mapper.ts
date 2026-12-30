import type { ErrorMapper } from '@/core/execution/error-mapper.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';

/**
 * Error mapper that preserves coded FsError values and normalizes other failures.
 */
export class NormalizingErrorMapper implements ErrorMapper {
  private readonly errors: ErrorNormalizer;

  /**
   * Creates the normalizing error mapper instance.
   *
   * @param errors The errors input.
   */
  public constructor(errors: ErrorNormalizer) {
    this.errors = errors;
  }

  /**
   * Maps the configured value.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  public map(error: unknown): FsError {
    if (FsError.is(error)) {
      return error;
    }
    return this.errors.from(error);
  }
}
