/**
 * Accumulated follow output and offsets for one poll cycle.
 */
export interface State {
  readonly appended: number;
  readonly offset: number;
  readonly output: readonly Buffer[];
}
