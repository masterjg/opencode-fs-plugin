import type { FsError } from './fs-error.js';
import type { FsErrorCode } from './fs-error-code.js';

/** Normalizes unknown failures into stable coded filesystem errors. */
export interface ErrorNormalizer {
  readonly code: (error: unknown) => string | undefined;
  readonly from: (error: unknown, fallback?: FsErrorCode) => FsError;
  readonly isMissing: (error: unknown) => boolean;
  readonly message: (error: unknown) => string;
}
