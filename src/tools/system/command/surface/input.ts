
/**
 * Input for the `command` tool.
 */
export interface Input {
  readonly args?: readonly string[];
  readonly command: string;
  readonly cwd?: string;
  readonly envVars?: Readonly<Record<string, string>>;
  readonly stdin?: string;
  readonly timeoutMs?: number;
}
