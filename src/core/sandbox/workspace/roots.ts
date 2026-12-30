/**
 * Minimal root metadata shared by sandbox resolution helpers.
 */
export interface Roots {
  readonly lexicalRoot: string;
  readonly root: string;
  readonly rootSep: string;
}
