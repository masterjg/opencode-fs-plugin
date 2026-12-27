import type { Ro } from '@/core/support/readonly/ro.js';
import type { UniqInput } from './uniq-input.js';

/** Mutable row state while deduplicating adjacent uniq lines. */
export interface UniqLineState {
  count: number;
  first: string;
  readonly input: Ro<UniqInput>;
  previous?: string;
}
