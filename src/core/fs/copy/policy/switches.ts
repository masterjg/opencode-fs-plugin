/**
 * Optional behavior switches shared by recursive copy operations.
 */
export interface Switches {
  readonly dereference?: boolean;
  readonly preserve?: boolean;
  readonly recursive?: boolean;
}
