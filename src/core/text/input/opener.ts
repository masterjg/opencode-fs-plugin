import type { OpenedTextInput } from '../opened-text-input.js';
import type { Operation as TextInputOperation } from './operation.js';

/** Opens tool input paths or stdin as a byte stream after target resolution. */
export interface Opener {
  readonly open: TextInputOperation<OpenedTextInput>;
}
