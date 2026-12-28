import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the tail tool. */
export interface TailInput extends PathsInput {
  readonly bytes?: number;
  readonly follow?: boolean;
  readonly fromStart?: boolean;
  readonly intervalMs?: number;
  readonly lines?: number;
  readonly maxBytes?: number;
  readonly quiet?: boolean;
  readonly timeoutMs?: number;
  readonly verbose?: boolean;
}
