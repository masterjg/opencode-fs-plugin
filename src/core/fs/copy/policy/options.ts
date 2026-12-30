import type { Limiter as CopyLimiter } from '@/core/fs/copy/policy/limiter.js';
import type { Replace as CopyReplace } from '@/core/fs/copy/operations/replace.js';
import type { Switches as CopySwitches } from '@/core/fs/copy/policy/switches.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * File-copy behavior switches shared by cp and mv fallback flows.
 */
export interface Options extends CopySwitches, CopyReplace {
  readonly concurrency: number;
  readonly limiter?: Ro<CopyLimiter>;
  readonly onSkip?: () => void;
  readonly signal?: Ro<AbortSignal>;
}
