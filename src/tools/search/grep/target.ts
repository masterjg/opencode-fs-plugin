/** One resolved grep target preserving the caller's requested spelling. */
export interface GrepTarget {
  readonly full: string;
  readonly requested: string;
}
