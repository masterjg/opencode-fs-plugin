/** One diff directory entry: a message line or a file pair. */
export type DiffEntry =
  | { readonly kind: 'text'; readonly text: string }
  | {
    readonly kind: 'file';
    readonly left: string;
    readonly right: string;
  };
