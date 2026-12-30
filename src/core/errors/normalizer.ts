import type { FsError } from '@/core/errors/fs-error.js';
import type { FsErrorCode } from '@/core/errors/fs-error-code.js';

/**
 * Normalizes unknown failures into stable coded filesystem errors.
 */
export interface Normalizer {
  readonly code: (error: unknown) => string | undefined;
  readonly from: (error: unknown, fallback?: FsErrorCode) => FsError;
  readonly isMissing: (error: unknown) => boolean;
  readonly message: (error: unknown) => string;
}
