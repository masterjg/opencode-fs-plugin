/**
 * Resolved copy behavior flags for one cp request.
 */
export interface Flags {
  readonly dereference: boolean;
  readonly preserve: boolean;
  readonly recursive: boolean;
}
