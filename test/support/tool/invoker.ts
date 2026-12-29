import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';

/** Invokes tool specs through a fixture context and decodes result text. */
const invoke = async <I>(
  tool: Ro<ToolSpec<I>>,
  fixture: Readonly<{ readonly ctx: Ro<RunContext> }>,
  input: NoInfer<Ro<I>>,
  io: Ro<IO> = {},
): Promise<ToolResult> => await tool.run(
  fixture.ctx,
  input,
  io,
);

const text = (result: Ro<ToolResult>): string => result.stdout.toString('utf8');

/** Shared tool invocation and result decoding helpers. */
export const invoker = { invoke, text };
