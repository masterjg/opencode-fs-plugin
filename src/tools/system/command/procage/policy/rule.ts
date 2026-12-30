/**
 * One filesystem access rule in a procage policy document.
 */
export interface Rule {
  readonly access: string;
  readonly target:
    | { readonly glob: string }
    | { readonly subpath: string };
}
