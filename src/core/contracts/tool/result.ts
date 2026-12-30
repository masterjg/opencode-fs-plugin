import type { ExitCode as ToolExitCode } from '@/core/contracts/tool/exit-code.js';

/**
 * Raw result produced by a tool before host rendering.
 */
export interface Result {
  readonly exitCode?: ToolExitCode;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly stderr?: string;
  readonly stdout: Buffer;
}
