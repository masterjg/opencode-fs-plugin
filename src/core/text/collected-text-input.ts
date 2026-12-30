import type { InputTarget } from '@/core/sandbox/targets/input-target.js';

/**
 * Fully buffered text-tool input plus its resolved targets.
 */
export interface CollectedTextInput {
  readonly data: Buffer;
  readonly targets: readonly InputTarget[];
}
