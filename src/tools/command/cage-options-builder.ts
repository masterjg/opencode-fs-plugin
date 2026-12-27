import type { CagedInput } from './caged-input.js';
import type { CageOptions } from './cage-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds procage cage options for one caged input. */
export interface CageOptionsBuilder {
  readonly build: (input: Ro<CagedInput>) => CageOptions;
}
