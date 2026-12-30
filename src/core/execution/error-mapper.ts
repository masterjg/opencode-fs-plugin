import type { CodedError } from '@/core/errors/coded-error.js';

/**
 * Maps unknown host or library failures into typed coded errors.
 */
export interface ErrorMapper<TError extends CodedError = CodedError> {
  readonly map: (error: unknown) => TError;
}
