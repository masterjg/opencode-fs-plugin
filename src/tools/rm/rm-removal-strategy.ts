import type { RmOptions } from './rm-options.js';
import type { RmTarget } from './rm-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Deletes one resolved filesystem entry according to rm options. */
export interface RmRemovalStrategy {
  readonly delete: (task: Ro<RmTarget>, options: Ro<RmOptions>) => Promise<void>;
}
