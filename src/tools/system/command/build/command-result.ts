import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { BuildCommandBody } from './command-body.js';
import type { BuildCommandMetadata } from './command-metadata.js';
import type { CommandBody } from '../surface/body.js';
import type { CommandMetadata } from '../surface/metadata.js';
import type { CommandReport } from '../execution/report.js';
import type { CommandResult } from '../execution/result.js';
import type { CommandResultBuilder } from '../execution/result-builder.js';
import type { ExecOutcome } from '../execution/exec-outcome.js';
import type { IsSandboxBlocked } from '../surface/is-sandbox-blocked.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolExitCode } from '@/core/contracts/tool/exit-code.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

/** Builds direct JSON or raw-stdout pipe results for a command report. */
export class BuildCommandResult implements CommandResultBuilder {
  private readonly builders: {
    readonly blocked: Ro<IsSandboxBlocked>;
    readonly body: BuildCommandBody;
    readonly metadata: BuildCommandMetadata;
  };

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor(
    metadata: BuildCommandMetadata,
    body: BuildCommandBody,
    blocked: Ro<IsSandboxBlocked>,
  ) {
    const builders = {
      blocked,
      body,
      metadata,
    };
    this.builders = builders;
  }

  private static exitCode(outcome: Ro<ExecOutcome>): ToolExitCode {
    return outcome.exitCode === ZERO ? ZERO : ONE;
  }

  private static pipedResult(
    outcome: Ro<ExecOutcome>,
    metadata: Ro<CommandMetadata>,
  ): CommandResult {
    return {
      exitCode: BuildCommandResult.exitCode(outcome),
      metadata: { ...metadata },
      stderr: outcome.stderr.toString('utf8'),
      stdout: outcome.stdout,
    };
  }

  public build(report: Ro<CommandReport>): CommandResult {
    const outcome: Ro<ExecOutcome> = report.attempt.outcome;
    const sandboxBlocked: boolean = this.builders.blocked.blocked(outcome);
    const metadata: CommandMetadata = this.builders.metadata.build(
      report,
      outcome,
      sandboxBlocked,
    );
    if (report.io.piped ?? false) {
      return BuildCommandResult.pipedResult(outcome, metadata);
    }
    const body: CommandBody = this.builders.body.build(
      metadata,
      report.attempt.mode,
      outcome,
      sandboxBlocked,
    );
    return this.results.text(
      JSON.stringify(
        body,
        null,
        TWO,
      ),
      { ...metadata },
      BuildCommandResult.exitCode(outcome),
    );
  }
}
