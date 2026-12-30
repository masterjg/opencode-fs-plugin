import type { Report as CommandReport } from '@/tools/system/command/execution/report.js';
import type { Result as CommandResult } from '@/tools/system/command/execution/result.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Builds the final direct or piped tool result for a command report.
 */
export interface ResultBuilder {
  readonly build: (report: Ro<CommandReport>) => CommandResult;
}
