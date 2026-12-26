import type { ResolvedTarget } from '../../sandbox/resolved-target.js';

/** Resolves one requested output path inside a sandbox. */
export interface OutputTargetResolver {
  readonly resolve: (target: string) => Promise<ResolvedTarget>;
}
