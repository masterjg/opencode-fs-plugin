import type { LineTextInput } from './line-text-input.js';
import type { TextInputOperation } from './text-input-operation.js';

/** Opens text-tool input as a decoded line stream. */
export interface TextLineInputReader {
  readonly readLines: TextInputOperation<LineTextInput>;
}
