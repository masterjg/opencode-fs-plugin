import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/** Prepared tar archive target, compression choice, and exclude matcher. */
export interface TarArchivePlan {
  readonly archive: ResolvedTarget;
  readonly excludes: ((input: string) => boolean) | undefined;
  readonly useGzip: boolean;
}
