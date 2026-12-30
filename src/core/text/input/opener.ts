import type { OpenedTextInput } from '@/core/text/opened-text-input.js';
import type { Operation as TextInputOperation } from '@/core/text/input/operation.js';

/**
 * Opens tool input paths or stdin as a byte stream after target resolution.
 */
export interface Opener {
  readonly open: TextInputOperation<OpenedTextInput>;
}
