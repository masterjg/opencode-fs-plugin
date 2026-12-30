/**
 * Resolved allowlisted executable path and its canonical target.
 */
export interface ResolvedExecutable {
  readonly path: string;
  readonly real: string;
}
