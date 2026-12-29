import type { Normalizer as ErrorNormalizer } from '../../support/errors/normalizer.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Metadata reader mapping missing and access failures. */
export class ErrorMappingMetadataReader {
  private readonly errors: Ro<ErrorNormalizer>;

  public constructor(errors: Ro<ErrorNormalizer>) {
    this.errors = errors;
  }

  public async read<T>(
    call: (target: string) => Promise<T>,
    full: string,
    label: string,
  ): Promise<T> {
    try {
      return await call(full);
    } catch (error: unknown) {
      if (this.errors.isMissing(error)) {
        throw new FsError(`Not found: "${label}"`, 'not-found');
      }
      throw this.errors.from(error, 'access');
    }
  }
}
