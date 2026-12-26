import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import { FsError } from '../support/errors/fs-error.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxMetadataReader } from './sandbox-metadata-reader.js';

/** Default metadata reader mapping missing and access failures. */
export class DefaultSandboxMetadataReader implements SandboxMetadataReader {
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
