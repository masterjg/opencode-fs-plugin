/**
 * Input accepting either one source or a source list.
 */
export interface SourcesInput {
  readonly source?: string;
  readonly sources?: readonly string[];
}
