import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorMapper } from '@/core/execution/error-mapper.js';
import type { JobExecutionGuard } from '@/tools/job/job-execution-guard.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Maps job control failures through a normalizing error mapper. */
export class JobFaultGuard implements JobExecutionGuard {
  private readonly mapper: Ro<ErrorMapper> = new NormalizingErrorMapper(new ErrnoErrorNormalizer());

  public async guard<T>(task: () => Promise<T>): Promise<T> {
    try {
      return await task();
    } catch (error: unknown) {
      throw this.mapper.map(error);
    }
  }
}
