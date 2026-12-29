import { NormalizingService as ErrorNormalizingService } from '@/core/support/errors/normalizing-service.js';

/** Runs filesystem operations while normalizing failures through an ErrorNormalizer. */
export class FsErrorNormalizingRunner extends ErrorNormalizingService {
  public async run<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
