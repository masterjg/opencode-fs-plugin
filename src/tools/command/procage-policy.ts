/** Minimal procage policy surface used by the command cage builder. */
export interface ProcagePolicy {
  readonly withProxy: (hosts: readonly string[]) => ProcagePolicy;
}
