import type { CommandExecutor } from './command-executor.js';
import type { CommandInput } from './command-input.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Handler implementing the `command` tool. */
export class CommandHandler implements ToolHandler<CommandInput> {
  private readonly executor: Ro<CommandExecutor>;

  public constructor(executor: Ro<CommandExecutor>) {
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
