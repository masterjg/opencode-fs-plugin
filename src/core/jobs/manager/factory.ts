import type { Manager as JobManager } from './manager.js';
import type { Options as JobManagerOptions } from './options.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Creates isolated job managers from configuration options. */
export interface Factory {
  readonly create: (options?: Ro<JobManagerOptions>) => JobManager;
}
