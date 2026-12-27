/** Output lines and match state produced for one searched buffer. */
export interface GrepMatch {
  readonly lines: readonly string[];
  readonly matched: boolean;
}
