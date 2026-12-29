/** Resolves configured or hardware-default concurrency limits. */
export interface ConcurrencyResolver {
  readonly auto: () => number;
  readonly resolve: (value: unknown) => number;
}
