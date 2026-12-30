import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { ErrorMapper } from '@/core/execution/error-mapper.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Maps job control failures through a normalizing error mapper.
 */
export class FaultGuard {
  private readonly mapper: Ro<ErrorMapper> = new NormalizingErrorMapper(new ErrnoErrorNormalizer());

  /**
   * Handles the guard operation.
   *
   * @param task The task input.
   * @returns The resulting value.
   */
  public async guard<T>(task: () => Promise<T>): Promise<T> {
    try {
      return await task();
    } catch (error: unknown) {
      throw this.mapper.map(error);
    }
  }
}
