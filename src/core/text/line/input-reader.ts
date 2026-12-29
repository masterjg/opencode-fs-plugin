import type { TextInput as LineTextInput } from './text-input.js';
import type { Operation as TextInputOperation } from '../input/operation.js';

/** Opens text-tool input as a decoded line stream. */
export interface InputReader {
  readonly readLines: TextInputOperation<LineTextInput>;
}
