/**
 * Inputs needed to translate one symbolic mode clause into permission bits.
 */
export interface ClauseBits {
  readonly current: number;
  readonly isDirectory: boolean;
  readonly mode: string;
  readonly permissions: string;
  readonly who: string;
  readonly whoMask: number;
}
