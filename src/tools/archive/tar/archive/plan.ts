import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * Prepared tar archive target, compression choice, and exclude matcher.
 */
export interface Plan {
  readonly archive: ResolvedTarget;
  readonly excludes: ((input: string) => boolean) | undefined;
  readonly useGzip: boolean;
}
