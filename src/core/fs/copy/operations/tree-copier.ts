import type { Options as CopyOptions } from '@/core/fs/copy/policy/options.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Copies filesystem trees with permission checks and bounded parallelism.
 */
export interface TreeCopier {
  readonly copyTree: (
    source: string,
    destination: string,
    options: Ro<CopyOptions>,
  ) => Promise<number>;
}
