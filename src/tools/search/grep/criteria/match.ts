/**
 * Output lines and match state produced for one searched buffer.
 */
export interface Match {
  readonly lines: readonly string[];
  readonly matched: boolean;
}
