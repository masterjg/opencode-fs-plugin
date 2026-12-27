import type { IdentityState } from './identity-state.js';
import type { IdInput } from './id-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Formats identity states into GNU `id`-compatible text. */
export interface IdentityFormatter {
  readonly full: (state: Ro<IdentityState>) => string;
  readonly only: (only: NonNullable<IdInput['only']>, state: Ro<IdentityState>) => string;
}
