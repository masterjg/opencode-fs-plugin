/** Resolved allowlisted executable path and its canonical target. */
export interface Executable {
  readonly path: string;
  readonly real: string;
}
