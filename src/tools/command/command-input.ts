
/** Input for the `command` tool. */
export interface CommandInput {
  readonly args?: readonly string[];
  readonly command: string;
  readonly cwd?: string;
  readonly envVars?: Readonly<Record<string, unknown>>;
  readonly stdin?: string;
  readonly timeoutMs?: number;
}
