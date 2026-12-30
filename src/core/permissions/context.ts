/**
 * Caller identity used for permission checks and rule lookups.
 */
export interface Context {
  readonly agent: string;
  readonly id: string;
  readonly messageID: string;
  readonly sessionID: string;
}
