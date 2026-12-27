/** Normalizes and validates archive member names. */
export interface MemberNameNormalizing {
  readonly normalize: (name: string) => string;
}
