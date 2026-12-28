/** Resolves Linux signal names to Node signal identifiers. */
export interface SignalLookup {
  readonly signalFor: (name: string) => NodeJS.Signals | undefined;
}
