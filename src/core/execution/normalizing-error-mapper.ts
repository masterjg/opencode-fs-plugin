import type { ErrorMapper } from '@/core/execution/error-mapper.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';

/** Error mapper that preserves coded FsError values and normalizes other failures. */
export class NormalizingErrorMapper implements ErrorMapper {
  private readonly errors: ErrorNormalizer;

  public constructor(errors: ErrorNormalizer) {
    this.errors = errors;
  }

  public map(error: unknown): FsError {
    if (FsError.is(error)) {
      return error;
    }
    return this.errors.from(error);
  }
}
