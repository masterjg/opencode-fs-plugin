import type { Report as CommandReport } from './report.js';
import type { Result as CommandResult } from './result.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the final direct or piped tool result for a command report. */
export interface ResultBuilder {
  readonly build: (report: Ro<CommandReport>) => CommandResult;
}
