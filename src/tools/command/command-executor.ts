import type { CommandInput } from './command-input.js';
import type { CommandResult } from './command-result.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Executes the full command preparation, attempt, cleanup, and report flow. */
export interface CommandExecutor {
  readonly execute: (
    ctx: Ro<RunContext>,
    input: Ro<CommandInput>,
    io: Ro<IO>,
  ) => Promise<CommandResult>;
}
