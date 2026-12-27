import type { CopyLimiter } from './copy-limiter.js';
import type { CopyReplace } from './copy-replace.js';
import type { CopySwitches } from './copy-switches.js';
import type { Ro } from '../../support/readonly/ro.js';

/** File-copy behavior switches shared by cp and mv fallback flows. */
export interface CopyOptions extends CopySwitches, CopyReplace {
  readonly concurrency: number;
  readonly limiter?: Ro<CopyLimiter>;
  readonly onSkip?: () => void;
  readonly signal?: Ro<AbortSignal>;
}
