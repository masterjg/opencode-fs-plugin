import type { JobManager } from './manager.js';
import type { JobManagerOptions } from './options.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Creates isolated job managers from configuration options. */
export interface JobManagerFactory {
  readonly create: (options?: Ro<JobManagerOptions>) => JobManager;
}
