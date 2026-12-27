import type { CopyLimiter } from './copy-limiter.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Ensures destination directories and missing parents exist when permitted by a limiter. */
export interface ParentDirectoryEnsurer {
  readonly ensureDirectory: (directory: string, limit?: Ro<CopyLimiter>) => Promise<void>;
  readonly ensureParent: (dest: string, limit?: Ro<CopyLimiter>) => Promise<void>;
}
