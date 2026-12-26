/** Computes permission masks for symbolic who selectors. */
export interface WhoMaskResolver {
  readonly mask: (who: string, umask: number) => number;
}
