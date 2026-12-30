/**
 * Minimal stat view exposing only permission mode bits.
 */
export interface ModeStatView {
  readonly mode: number | bigint;
}
