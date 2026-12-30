/**
 * One resolved grep target preserving the caller's requested spelling.
 */
export interface Target {
  readonly full: string;
  readonly requested: string;
}
