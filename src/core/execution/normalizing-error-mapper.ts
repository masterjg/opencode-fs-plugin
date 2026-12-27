import type { ErrorMapper } from './error-mapper.js';
import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import { FsError } from '../support/errors/fs-error.js';

/** Error mapper that preserves coded FsError values and normalizes other failures. */
export class NormalizingErrorMapper implements ErrorMapper {
  private readonly errors: ErrorNormalizer;

  public constructor(errors: ErrorNormalizer) {
    this.errors = errors;
  }

  public map(error: unknown): FsError {
    if (error instanceof FsError) {
      return error;
    }
    return this.errors.from(error);
  }
}
