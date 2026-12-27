/** Normalizes filesystem names into slash-separated archive names. */
export interface ArchiveNamer {
  readonly name: (name: string) => string;
}
