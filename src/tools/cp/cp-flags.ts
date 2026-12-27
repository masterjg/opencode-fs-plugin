/** Resolved copy behavior flags for one cp request. */
export interface CpFlags {
  readonly dereference: boolean;
  readonly preserve: boolean;
  readonly recursive: boolean;
}
