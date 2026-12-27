import type { CommandReport } from './command-report.js';
import type { CommandResult } from './command-result.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the final direct or piped tool result for a command report. */
export interface CommandResultBuilder {
  readonly build: (report: Ro<CommandReport>) => CommandResult;
}
