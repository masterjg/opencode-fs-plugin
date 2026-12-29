import type { Buf } from '@/core/support/readonly/buf.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/** One resolved split chunk write request. */
export interface SplitWriteRequest {
  readonly chunk: Buf;
  readonly target: ResolvedTarget;
}
