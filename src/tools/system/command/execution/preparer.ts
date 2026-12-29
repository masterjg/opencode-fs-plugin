import type { Input as CommandInput } from '../surface/input.js';
import type { PreparedCagedCommand } from './prepared-caged-command.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Validates and prepares one command input before execution. */
export interface Preparer {
  readonly prepare: (ctx: Ro<RunContext>, input: Ro<CommandInput>) => Promise<PreparedCagedCommand>;
}
