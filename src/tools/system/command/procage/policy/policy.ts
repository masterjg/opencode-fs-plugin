/**
 * Minimal procage policy surface used by the command cage builder.
 */
export interface Policy {
  readonly withProxy: (hosts: readonly string[]) => Policy;
}
