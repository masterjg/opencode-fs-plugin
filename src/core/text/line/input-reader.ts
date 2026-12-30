import type { TextInput as LineTextInput } from '@/core/text/line/text-input.js';
import type { Operation as TextInputOperation } from '@/core/text/input/operation.js';

/**
 * Opens text-tool input as a decoded line stream.
 */
export interface InputReader {
  readonly readLines: TextInputOperation<LineTextInput>;
}
