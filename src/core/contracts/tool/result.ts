import type { ExitCode as ToolExitCode } from './exit-code.js';

/** Raw result produced by a tool before host rendering. */
export interface Result {
  readonly exitCode?: ToolExitCode;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly stderr?: string;
  readonly stdout: Buffer;
}
