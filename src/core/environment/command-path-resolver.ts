/** Resolves and validates trusted command executable directories. */
export interface CommandPathResolver {
  readonly resolve: (
    raw: unknown,
    sandboxRoot: string,
    concurrency: number,
  ) => Promise<readonly string[]>;
}
