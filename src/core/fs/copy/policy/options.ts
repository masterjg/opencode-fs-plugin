import type { CopyLimiter } from './limiter.js';
import type { CopyReplace } from '../operations/replace.js';
import type { CopySwitches } from './switches.js';
import type { Ro } from '../../../support/readonly/ro.js';

/** File-copy behavior switches shared by cp and mv fallback flows. */
export interface CopyOptions extends CopySwitches, CopyReplace {
  readonly concurrency: number;
  readonly limiter?: Ro<CopyLimiter>;
  readonly onSkip?: () => void;
  readonly signal?: Ro<AbortSignal>;
}
