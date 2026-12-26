/** Raw plugin options supplied through the OpenCode configuration. */
export interface OptionsContext {
  readonly options: {
    readonly commandEnvFiles?: unknown;
    readonly commandEnvVars?: unknown;
    readonly commandPaths?: unknown;
    readonly concurrency?: unknown;
    readonly jobDir?: unknown;
  };
}
