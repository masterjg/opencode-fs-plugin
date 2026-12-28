import type { ErrorMapper } from './error-mapper.js';
import type { FsError } from '../support/errors/fs-error.js';

/** Error mapper that converts failures into FsError values. */
export type FsErrorMapper = ErrorMapper<FsError>;
