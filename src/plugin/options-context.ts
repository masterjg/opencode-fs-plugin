/**
 * Raw plugin options supplied through the OpenCode configuration.
 */
export interface OptionsContext {
  readonly options: {
    readonly commandEnvFiles?: readonly string[];
    readonly commandEnvVars?: Readonly<Record<string, string>>;
    readonly commandPaths?: readonly string[];
    readonly concurrency?: number;
    readonly jobDir?: string;
  };
}
