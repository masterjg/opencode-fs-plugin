/** Computes archive member names from requested filesystem paths. */
export interface ArchiveSourceNaming {
  readonly name: (
    requested: string,
    full: string,
    base: string,
    root: string,
  ) => string;
}
