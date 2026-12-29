/** One filesystem access rule in a procage policy document. */
export interface ProcagePolicyRule {
  readonly access: string;
  readonly target:
    | { readonly glob: string }
    | { readonly subpath: string };
}
