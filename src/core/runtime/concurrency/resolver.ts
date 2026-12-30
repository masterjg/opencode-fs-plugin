/**
 * Resolves configured or hardware-default concurrency limits.
 */
export interface Resolver {
  readonly auto: () => number;
  readonly resolve: (value: unknown) => number;
}
