import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { TrashPaths } from './trash-paths.js';

/** Resolves and prepares XDG trash directories. */
export interface TrashPathProvider {
  readonly ensure: (runtime: Ro<Runtime>, directories: Ro<TrashPaths>) => Promise<void>;
  readonly resolve: (runtime: Ro<Runtime>) => TrashPaths;
}
