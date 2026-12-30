/**
 * OpenCode tool call metadata passed to the plugin execution boundary.
 */
export interface ExecutionContext {
  readonly agent: string;
  readonly id: string;
  readonly messageID: string;
  readonly sessionID: string;
  readonly signal: AbortSignal;
}
