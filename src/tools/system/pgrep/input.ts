
/** Validated input for the pgrep tool. */
export interface PgrepInput {
  readonly count?: boolean;
  readonly delimiter?: string;
  readonly full?: boolean;
  readonly ignoreCase?: boolean;
  readonly newest?: boolean;
  readonly oldest?: boolean;
  readonly pattern: string;
  readonly user?: string;
}
