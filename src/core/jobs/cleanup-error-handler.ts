/** Runs cleanup actions while swallowing non-fatal failures. */
export interface CleanupErrorHandler {
  readonly tolerate: (action: () => Promise<void>) => Promise<void>;
}
