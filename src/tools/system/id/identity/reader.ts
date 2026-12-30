import type { State as IdentityState } from '@/tools/system/id/identity/state.js';

/**
 * Reads the current process identity and group memberships.
 */
export interface Reader {
  readonly read: () => Promise<IdentityState>;
}
