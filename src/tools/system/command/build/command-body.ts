import type { Body as BaseCommandBody } from '../surface/body.js';

import type { BlockedHint } from '../guards/blocked-hint.js';
import type { Metadata as CommandMetadata } from '../surface/metadata.js';
import type { ExecOutcome } from '../execution/exec-outcome.js';
import type { Mode as NetworkMode } from '../network/mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the direct-call JSON body and optional sandbox hint. */
export class CommandBody {
  private readonly hints: BlockedHint;

  public constructor(hints: BlockedHint) {
    this.hints = hints;
  }

  public build(
    metadata: Ro<CommandMetadata>,
    mode: NetworkMode,
    outcome: Ro<ExecOutcome>,
    sandboxBlocked: boolean,
  ): BaseCommandBody {
    const body: BaseCommandBody = {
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
