/** Extracts canonical roots from external-directory rule resources. */
export interface RootPatternExtractor {
  readonly extract: (resource: string) => string | undefined;
}
