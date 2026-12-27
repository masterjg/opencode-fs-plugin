import type { FsError } from '@/core/support/errors/fs-error.js';

/** Maps curl failures into stable coded errors. */
export interface CurlErrorMapper {
  readonly map: (error: unknown) => FsError;
}
