import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import type { Result as CommandResult } from '@/tools/system/command/execution/result.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Executes the full command preparation, attempt, cleanup, and report flow.
 */
export interface Executor {
  readonly execute: (
    ctx: Ro<RunContext>,
    input: Ro<CommandInput>,
    io: Ro<IO>,
  ) => Promise<CommandResult>;
}
