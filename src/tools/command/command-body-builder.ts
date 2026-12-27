import type { CommandBody } from './command-body.js';
import type { CommandMetadata } from './command-metadata.js';
import type { ExecOutcome } from './exec-outcome.js';
import type { NetworkMode } from './network-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the direct-call JSON body for one command outcome. */
export interface CommandBodyBuilder {
  readonly build: (
    metadata: Ro<CommandMetadata>,
    mode: NetworkMode,
    outcome: Ro<ExecOutcome>,
    sandboxBlocked: boolean,
  ) => CommandBody;
}
