/** Wraps one fold input line into output chunks. */
export interface FoldLineWrapping {
  readonly wrap: (
    text: string,
    width: number,
    spaces: boolean,
  ) => string[];
}
