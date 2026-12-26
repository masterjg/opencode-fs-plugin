/** Matches filesystem errors indicating an existing destination. */
export interface ExistsErrorMatcher {
  readonly matches: (error: unknown) => boolean;
}
