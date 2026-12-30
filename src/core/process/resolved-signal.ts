/**
 * Resolved signal name and Node signal identifier.
 */
export interface ResolvedSignal {
  readonly name: string;
  readonly signal: NodeJS.Signals;
}
