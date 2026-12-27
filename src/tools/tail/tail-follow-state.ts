/** Accumulated follow output and offsets for one poll cycle. */
export interface TailFollowState {
  readonly appended: number;
  readonly offset: number;
  readonly output: readonly Buffer[];
}
