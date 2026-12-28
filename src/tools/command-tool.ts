import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { CommandHandler } from '@/tools/command/command-handler.js';
import type { CommandInput } from '@/tools/command/command-input.js';
import { CommandSchema } from '@/tools/command/command-schema.js';
import { ExecuteCommand } from '@/tools/command/execute-command.js';

/** Tool specification for the `command` tool. */
export class CommandTool extends CatalogTool<CommandInput> {
  public constructor() {
    super(new CommandSchema(), new CommandHandler(ExecuteCommand.create()));
  }
}
