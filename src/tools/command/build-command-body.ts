import type { BlockedHint } from './blocked-hint.js';

import type { CommandBody } from './command-body.js';
import type { CommandMetadata } from './command-metadata.js';
import type { ExecOutcome } from './exec-outcome.js';
import type { NetworkMode } from './network-mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the direct-call JSON body and optional sandbox hint. */
export class BuildCommandBody {
  private readonly hints: BlockedHint;

  public constructor(hints: BlockedHint) {
    this.hints = hints;
  }

  public build(
    metadata: Ro<CommandMetadata>,
    mode: NetworkMode,
    outcome: Ro<ExecOutcome>,
    sandboxBlocked: boolean,
  ): CommandBody {
    const body: CommandBody = {
      ...metadata,
      stderr: outcome.stderr.toString('utf8'),
      stdout: outcome.stdout.toString('utf8'),
      violations: outcome.violations,
    };
    if (!sandboxBlocked) {
      return body;
    }
    return {
      ...body,
      hint: this.hints.build(mode),
    };
  }
}
