import type { Body as BaseCommandBody } from '@/tools/system/command/surface/body.js';

import type { BlockedHint } from '@/tools/system/command/guards/blocked-hint.js';
import type { Metadata as CommandMetadata } from '@/tools/system/command/surface/metadata.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { Mode as NetworkMode } from '@/tools/system/command/network/mode.js';
import type { Ro } from '@/core/readonly/ro.js';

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
