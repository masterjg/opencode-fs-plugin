import { ErrorNormalizingService } from '@/core/support/errors/error-normalizing-service.js';
import type { FsErrorNormalizing } from './fs-error-normalizing.js';

/** Runs filesystem operations while normalizing failures through an ErrorNormalizer. */
export class FsErrorNormalizingRunner extends ErrorNormalizingService implements FsErrorNormalizing {
  public async run<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
