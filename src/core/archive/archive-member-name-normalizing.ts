/** Normalizes and validates archive member names. */
export interface ArchiveMemberNameNormalizing {
  readonly normalize: (name: string) => string;
}
