import type { OpenedTextInput } from './opened-text-input.js';
import type { TextInputOperation } from './text-input-operation.js';

/** Opens tool input paths or stdin as a byte stream after target resolution. */
export interface TextInputOpener {
  readonly open: TextInputOperation<OpenedTextInput>;
}
