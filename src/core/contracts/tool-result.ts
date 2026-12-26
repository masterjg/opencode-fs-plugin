/** Raw result produced by a tool before host rendering. */
export interface ToolResult {
  readonly exitCode?: 0 | 1 | 2;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly stderr?: string;
  readonly stdout: Buffer;
}
