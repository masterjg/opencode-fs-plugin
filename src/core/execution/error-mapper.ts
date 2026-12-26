import type { CodedError } from '../support/errors/coded-error.js';

/** Maps unknown host or library failures into typed coded errors. */
export interface ErrorMapper {
  readonly map: (error: unknown) => CodedError;
}
