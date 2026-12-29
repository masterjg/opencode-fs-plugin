import type { IO } from '@/core/contracts/io.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Request for reading one inline or stdin archive member. */
export interface InlineMemberRequest {
  readonly archive: Ro<ResolvedTarget>;
  readonly input?: string | undefined;
  readonly io: Ro<IO>;
  readonly member?: string | undefined;
}
