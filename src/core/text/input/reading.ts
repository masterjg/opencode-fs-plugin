import type { TextInputOperation } from './operation.js';

/** Reads a text tool's input paths or stdin into a result. */
export interface TextInputReading<TResult> {
  readonly read: TextInputOperation<TResult>;
}
