import type { CurlDeliverer } from './curl-deliverer.js';
import type { CurlHttpRequester } from './curl-http-requester.js';
import type { CurlStatusValidator } from './curl-status-validator.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Collaborators used by the curl request performer. */
export interface CurlRequesterDependencies {
  readonly deliverer: Ro<CurlDeliverer>;
  readonly follower: Ro<CurlHttpRequester>;
  readonly status: Ro<CurlStatusValidator>;
}
