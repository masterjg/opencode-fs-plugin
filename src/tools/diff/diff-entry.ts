/** One diff directory entry: a message line, common-directory note, or file pair. */
export type DiffEntry =
  | { readonly kind: 'common-directory'; readonly text: string }
  | { readonly kind: 'text'; readonly text: string }
  | {
    readonly kind: 'file';
    readonly left: string;
    readonly right: string;
  };
