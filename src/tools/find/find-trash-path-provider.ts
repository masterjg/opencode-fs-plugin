import type { FindTrashPaths } from './find-trash-paths.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Resolves and creates XDG home-trash directories for find actions. */
export interface FindTrashPathProvider {
  readonly prepare: (
    runtime: Ro<Runtime>,
    assertTrusted: (resources: readonly string[]) => Promise<void>,
  ) => Promise<FindTrashPaths>;
}
