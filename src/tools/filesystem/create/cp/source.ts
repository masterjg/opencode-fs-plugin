/**
 * Resolved copy source metadata used for planning and safety checks.
 */
export interface Source {
  readonly dev: number;
  readonly full: string;
  readonly ino: number;
  readonly isDirectory: boolean;
  readonly isSymlink: boolean;
  readonly referent: { readonly dev: number; readonly ino: number } | undefined;
  readonly requested: string;
}
