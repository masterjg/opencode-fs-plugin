import type { DiffInput } from './diff-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Inputs for creating one unified two-file patch. */
export interface DiffPatchRequest {
  readonly input?: Ro<DiffInput>;
  readonly left: string;
  readonly newText: string;
  readonly oldText: string;
  readonly right: string;
  readonly unified: number;
}
