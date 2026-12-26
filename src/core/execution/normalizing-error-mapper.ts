import type { ErrorMapper } from './error-mapper.js';
import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import type { FsError } from '../support/errors/fs-error.js';

/** Error mapper that delegates unknown failures to an injected normalizer. */
export class NormalizingErrorMapper implements ErrorMapper {
  private readonly errors: ErrorNormalizer;

  public constructor(errors: ErrorNormalizer) {
    this.errors = errors;
  }

  public map(error: unknown): FsError {
    return this.errors.from(error);
  }
}
