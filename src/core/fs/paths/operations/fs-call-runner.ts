import type { FsErrorCode } from '@/core/errors/fs-error-code.js';

/**
 * Runs filesystem calls while mapping failures to stable FsError values.
 */
export interface FsCallRunner {
  readonly run: <T>(
    call: () => Promise<T>,
    fallback?: FsErrorCode,
  ) => Promise<T>;
}
