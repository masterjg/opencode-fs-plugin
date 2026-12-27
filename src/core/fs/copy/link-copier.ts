import type { LinkJob } from './link-job.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Recreates one symbolic link according to copy job options. */
export interface LinkCopier {
  readonly copyLink: (job: Ro<LinkJob>) => Promise<number>;
}
