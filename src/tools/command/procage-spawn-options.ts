/** Minimal procage spawn options passed to the caged child. */
export interface ProcageSpawnOptions {
  readonly cwd?: string;
  readonly env?: Record<string, string | number>;
  readonly stdin?: boolean;
}
