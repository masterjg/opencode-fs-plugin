import type { FsCallRunner } from '../paths/fs-call-runner.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';

/** Collaborators required by the runtime source-stats reader. */
export interface SourceStatsReaderDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly runtime: Ro<Runtime>;
}
