import type { Decider as NetworkDecider } from '@/tools/system/command/network/decider.js';

/**
 * Builds a procage flow decider backed by one permission assertion callback.
 */
export interface DeciderFactory {
  readonly create: (assertNetwork: (resource: string) => Promise<void>) => NetworkDecider;
}
