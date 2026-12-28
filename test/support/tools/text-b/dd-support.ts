import type { DdInput } from '@/tools/dd/dd-input.js';
import { DdTool } from '@/tools/dd-tool.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { textToolSupport } from '@support/tools/text-b/text-tool-support.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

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

/** Shared dd tool stdin invocation helpers. */
export const ddSupport = { runStdin };
