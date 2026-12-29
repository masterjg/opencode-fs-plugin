import type { State as IdentityState } from './state.js';

/** Reads the current process identity and group memberships. */
export interface Reader {
  readonly read: () => Promise<IdentityState>;
}
