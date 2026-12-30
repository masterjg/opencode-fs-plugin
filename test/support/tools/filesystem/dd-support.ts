import type { Input as DdInput } from '@/tools/filesystem/create/dd/input.js';
import { DdTool } from '@/tools/filesystem/create/dd-tool.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Runs the stdin.
 *
 * @param ctx The ctx input.
 * @param input The input argument.
 * @param stdin The stdin input.
 * @returns The resulting value.
 */
const runStdin = async (
  ctx: Ro<RunContext>,
  input: Ro<DdInput>,
  stdin: string,
): Promise<ToolResult> => await textToolSupport.run(
  new DdTool(),
  ctx,
  input,
  textToolSupport.stdin(stdin),
);

/**
 * Shared dd tool stdin invocation helpers.
 */
export const ddSupport = { runStdin };
