/** Matches permission action names against external-directory patterns. */
export interface ExternalActionMatcher {
  readonly matches: (action: string) => boolean;
}
