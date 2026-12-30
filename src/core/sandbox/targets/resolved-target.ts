/**
 * Resolved filesystem target, preserving the caller's requested spelling.
 */
export interface ResolvedTarget {
  readonly full: string;
  readonly outside: boolean;
  readonly realAncestor: string;
  readonly requested: string;
}
