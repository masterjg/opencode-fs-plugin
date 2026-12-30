import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Options as JobManagerOptions } from '@/core/jobs/manager/options.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Creates isolated job managers from configuration options.
 */
export interface Factory {
  readonly create: (options?: Ro<JobManagerOptions>) => JobManager;
}
