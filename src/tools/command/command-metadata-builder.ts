import type { CommandMetadata } from './command-metadata.js';
import type { CommandReport } from './command-report.js';
import type { ExecOutcome } from './exec-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds structured metadata for one command outcome. */
export interface CommandMetadataBuilder {
  readonly build: (
    report: Ro<CommandReport>,
    outcome: Ro<ExecOutcome>,
    sandboxBlocked: boolean,
  ) => CommandMetadata;
}
