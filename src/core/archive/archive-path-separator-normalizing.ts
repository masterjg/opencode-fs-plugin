/** Normalizes filesystem names into slash-separated archive names. */
export interface ArchivePathSeparatorNormalizing {
  readonly name: (name: string) => string;
}
