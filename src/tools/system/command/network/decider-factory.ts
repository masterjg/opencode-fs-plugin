import type { NetworkDecider } from './decider.js';

/** Builds a procage flow decider backed by one permission assertion callback. */
export interface NetworkDeciderFactory {
  readonly create: (assertNetwork: (resource: string) => Promise<void>) => NetworkDecider;
}
