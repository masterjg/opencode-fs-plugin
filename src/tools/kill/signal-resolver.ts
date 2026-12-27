import type { ResolvedSignal } from '@/tools/kill/resolved-signal.js';

/** Resolves an optional signal name to its concrete signal. */
export interface SignalResolver {
  readonly resolve: (name: string | undefined) => ResolvedSignal;
}
