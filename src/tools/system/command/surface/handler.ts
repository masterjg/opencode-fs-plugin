import type { Executor as CommandExecutor } from '@/tools/system/command/execution/executor.js';
import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/** Handler implementing the `command` tool. */
export class Handler implements ToolHandler<CommandInput> {
  private readonly executor: CommandExecutor;

  public constructor(executor: CommandExecutor) {
    this.executor = executor;
  }

  public readonly execute: ToolHandler<CommandInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<CommandInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> => {
    const result = await this.executor.execute(
      ctx,
      input,
      io,
    );
    return result;
  };
}
