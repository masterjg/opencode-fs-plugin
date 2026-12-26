import type { Limiter } from '../../runtime/concurrency/limiter.js';
import type { Ro } from '../../support/readonly/ro.js';

/** File-copy behavior switches shared by cp and mv fallback flows. */
export interface CopyOptions {
  readonly concurrency: number;
  readonly dereference?: boolean;
  readonly limiter?: Limiter;
  readonly noClobber?: boolean;
  readonly onSkip?: () => void;
  readonly preserve?: boolean;
  readonly recursive?: boolean;
  readonly signal?: Ro<AbortSignal>;
  readonly update?: boolean;
}
