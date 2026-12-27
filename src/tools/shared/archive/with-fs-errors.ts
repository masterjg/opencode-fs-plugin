import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { FsErrorNormalizing } from './fs-error-normalizing.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Runs filesystem operations while normalizing failures through an ErrorNormalizer. */
export class FsErrorNormalizingRunner implements FsErrorNormalizing {
  private readonly errors: Ro<ErrorNormalizer>;

  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.errors = errors;
  }

  public async run<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
