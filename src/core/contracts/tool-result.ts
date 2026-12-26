import type { ToolExitCode } from './tool-exit-code.js';

/** Raw result produced by a tool before host rendering. */
export interface ToolResult {
  readonly exitCode?: ToolExitCode;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly stderr?: string;
  readonly stdout: Buffer;
}
