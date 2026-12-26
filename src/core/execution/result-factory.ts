import type { Buf } from '../support/readonly/buf.js';
import type { Ro } from '../support/readonly/ro.js';
import type { ToolExitCode } from '../contracts/tool-exit-code.js';
import type { ToolResult } from '../contracts/tool-result.js';

/** Builds raw tool result values uniformly. */
export interface ResultFactory {
  readonly binary: (
    data: Buf,
    metadata?: Ro<Record<string, unknown>>,
    exitCode?: ToolExitCode,
  ) => ToolResult;
  readonly json: (
    value: unknown,
    metadata?: Ro<Record<string, unknown>>,
    exitCode?: ToolExitCode,
  ) => ToolResult;
  readonly text: (
    text: string,
    metadata?: Ro<Record<string, unknown>>,
    exitCode?: ToolExitCode,
  ) => ToolResult;
}
