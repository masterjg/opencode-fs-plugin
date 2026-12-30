import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as CommandHandler } from '@/tools/system/command/surface/handler.js';
import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import { Schema as CommandSchema } from '@/tools/system/command/surface/schema.js';
import { ExecuteCommand } from '@/tools/system/command/execution/execute-command.js';

/**
 * Tool specification for the `command` tool.
 */
export class CommandTool extends CatalogTool<CommandInput> {
  public constructor() {
    super(new CommandSchema(), new CommandHandler(ExecuteCommand.create()));
  }
}
