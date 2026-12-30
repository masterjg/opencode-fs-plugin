/**
 * Minimal procage spawn options passed to the caged child.
 */
export interface SpawnOptions {
  readonly cwd?: string;
  readonly env?: Record<string, string | number>;
  readonly stdin?: boolean;
}
