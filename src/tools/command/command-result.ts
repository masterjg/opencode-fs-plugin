import type { CommandMetadata } from './command-metadata.js';
import type { ToolExitCode } from '@/core/contracts/tool-exit-code.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

interface CommandPipeResult {
  readonly exitCode: ToolExitCode;
  readonly metadata: CommandMetadata;
  readonly stderr: string;
  readonly stdout: Buffer;
}

/** Direct JSON result or raw-stdout pipe stage result returned by command. */
export type CommandResult = ToolResult | CommandPipeResult;
