/**
 * One rendered directory diff entry.
 */
export interface RenderedDiffEntry {
  readonly differs: boolean;
  readonly line: string | undefined;
}
