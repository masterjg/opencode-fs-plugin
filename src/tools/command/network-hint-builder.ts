import type { NetworkMode } from './network-mode.js';

/** Builds the sandbox denial hint for one network mode. */
export interface NetworkHintBuilder {
  readonly build: (mode: NetworkMode) => string;
}
