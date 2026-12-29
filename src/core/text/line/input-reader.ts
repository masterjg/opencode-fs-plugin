import type { LineTextInput } from './text-input.js';
import type { TextInputOperation } from '../input/operation.js';

/** Opens text-tool input as a decoded line stream. */
export interface TextLineInputReader {
  readonly readLines: TextInputOperation<LineTextInput>;
}
