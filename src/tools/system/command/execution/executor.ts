import type { Input as CommandInput } from '../surface/input.js';
import type { Result as CommandResult } from './result.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Executes the full command preparation, attempt, cleanup, and report flow. */
export interface Executor {
  readonly execute: (
    ctx: Ro<RunContext>,
    input: Ro<CommandInput>,
    io: Ro<IO>,
  ) => Promise<CommandResult>;
}
