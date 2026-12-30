import { NormalizingService as ErrorNormalizingService } from '@/core/errors/normalizing-service.js';

/**
 * Runs filesystem operations while normalizing failures through an ErrorNormalizer.
 */
export class FsErrorNormalizingRunner extends ErrorNormalizingService {
  /**
   * Runs the configured value.
   *
   * @param operation The operation input.
   * @returns The resulting value.
   */
  public async run<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
