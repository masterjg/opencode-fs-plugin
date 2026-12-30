/**
 * Options for configuring filesystem write test fixtures.
 */
export interface WriteFixtureOptions {
  readonly concurrency?: number;
  readonly env?: (root: string) => Readonly<Record<string, string | undefined>>;
  readonly runtimeOverrides?: Readonly<Record<string, unknown>>;
  readonly sandboxOverrides?: Readonly<Record<string, unknown>>;
}
