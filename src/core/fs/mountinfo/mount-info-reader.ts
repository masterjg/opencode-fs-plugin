import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Reads raw /proc/self/mountinfo text. */
export interface MountInfoReader {
  readonly read: (runtime: Ro<Runtime>) => Promise<string>;
}
