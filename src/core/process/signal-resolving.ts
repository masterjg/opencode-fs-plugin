import type { ResolvedSignal } from '@/core/process/resolved-signal.js';

/** Resolves an optional signal name to its concrete signal. */
export interface SignalResolving {
  readonly resolve: (name: string | undefined) => ResolvedSignal;
}
