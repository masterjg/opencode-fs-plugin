import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Metadata reader mapping missing and access failures.
 */
export class ErrorMappingMetadataReader {
  private readonly errors: Ro<ErrorNormalizer>;

  /**
   * Creates the error mapping metadata reader instance.
   *
   * @param errors The errors input.
   */
  public constructor(errors: Ro<ErrorNormalizer>) {
    this.errors = errors;
  }

  /**
   * Reads the configured value.
   *
   * @param call The call input.
   * @param full The full input.
   * @param label The label input.
   * @returns The resulting value.
   */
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
