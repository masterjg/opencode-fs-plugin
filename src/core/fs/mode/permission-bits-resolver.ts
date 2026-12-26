import type { ClauseBits } from './clause-bits.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Translates symbolic permission letters into masked permission bits. */
export interface PermissionBitsResolver {
  readonly resolve: (clause: Ro<ClauseBits>) => number;
}
