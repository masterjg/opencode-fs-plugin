import type { ErrorMapper } from '@/core/execution/error-mapper.js';
import type { FsError } from '@/core/errors/fs-error.js';

/**
 * Error mapper that converts failures into FsError values.
 */
export type FsErrorMapper = ErrorMapper<FsError>;
