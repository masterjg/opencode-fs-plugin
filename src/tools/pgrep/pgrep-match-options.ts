/** Resolved matching options for pgrep. */
export interface PgrepMatchOptions {
  readonly full: boolean;
  readonly newest: boolean;
  readonly oldest: boolean;
  readonly regex: RegExp;
  readonly uid: number | undefined;
}
