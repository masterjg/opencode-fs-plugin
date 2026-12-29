import type { Input as DiffInput } from './input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Inputs for creating one unified two-file patch. */
export interface PatchRequest {
  readonly input?: Ro<DiffInput>;
  readonly left: string;
  readonly newText: string;
  readonly oldText: string;
  readonly right: string;
  readonly unified: number;
}
