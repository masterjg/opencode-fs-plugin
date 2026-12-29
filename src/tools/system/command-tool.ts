import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { CommandHandler } from '@/tools/system/command/surface/handler.js';
import type { CommandInput } from '@/tools/system/command/surface/input.js';
import { CommandSchema } from '@/tools/system/command/surface/schema.js';
import { ExecuteCommand } from '@/tools/system/command/execution/execute-command.js';

/** Tool specification for the `command` tool. */
export class CommandTool extends CatalogTool<CommandInput> {
  public constructor() {
    super(new CommandSchema(), new CommandHandler(ExecuteCommand.create()));
  }
}
