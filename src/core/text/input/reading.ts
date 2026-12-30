import type { Operation as TextInputOperation } from '@/core/text/input/operation.js';

/**
 * Reads a text tool's input paths or stdin into a result.
 */
export interface Reading<TResult> {
  readonly read: TextInputOperation<TResult>;
}
