import type { IdentityState } from './state.js';

/** Reads the current process identity and group memberships. */
export interface IdentityReader {
  readonly read: () => Promise<IdentityState>;
}
