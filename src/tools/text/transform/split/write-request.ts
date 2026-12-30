import type { Buf } from '@/core/readonly/buf.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * One resolved split chunk write request.
 */
export interface WriteRequest {
  readonly chunk: Buf;
  readonly target: ResolvedTarget;
}
