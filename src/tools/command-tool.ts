import { CommandHandler } from './command/command-handler.js';
import type { CommandInput } from './command/command-input.js';
import { CommandSchema } from './command/command-schema.js';
import { ExecuteCommand } from './command/execute-command.js';
import type { IO } from '@/core/contracts/io.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

const DESCRIPTION: string = 'Run an executable allowed by fs_command in a procage sandbox without a shell. '
  + 'Direct calls return JSON; pipe stages pass raw stdout. An optional per-call `envVars` overwrites selected '
  + 'plugin `commandEnvVars` or `commandEnvFiles` values for this invocation only. Trusted executable '
  + 'directories configured by the plugin `commandPaths` option are searched before PATH; they are not '
  + 'per-call arguments. Network egress uses procage\'s per-run proxy (transparent for proxy-unaware '
  + 'TCP on Linux tier T1) and asks fs_command_network for each flow\'s host; IPv4 TCP is supported, '
  + 'while non-DNS UDP/QUIC and IPv6 AAAA-only transparent paths are unsupported.';
const MUTATES: boolean = true;
const NAME: string = 'command';
const PIPEABLE: PipeMode = 'filter';

/** Tool specification for the `command` filesystem tool. */
export class CommandTool implements ToolSpec<CommandInput> {
  public readonly description: string = DESCRIPTION;

  public readonly mutates: boolean = MUTATES;

  public readonly name: string = NAME;

  public readonly pipeable: PipeMode = PIPEABLE;

  public readonly schema: TSchema;

  private readonly handler: CommandHandler = new CommandHandler(ExecuteCommand.create());

  public constructor() {
    this.schema = new CommandSchema().schema;
  }

  public readonly run: ToolHandler<CommandInput>['execute'] = async (
    ctx: Ro<RunContext>,
    input: Ro<CommandInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> => await this.handler.execute(
    ctx,
    input,
    io,
  );
}
