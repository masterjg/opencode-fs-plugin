import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CommandBody } from './command-body.js';
import type { CommandBodyBuilder } from './command-body-builder.js';
import type { CommandMetadata } from './command-metadata.js';
import type { CommandMetadataBuilder } from './command-metadata-builder.js';
import type { CommandReport } from './command-report.js';
import type { CommandResult } from './command-result.js';
import type { CommandResultBuilder } from './command-result-builder.js';
import type { ExecOutcome } from './exec-outcome.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SandboxBlockedChecker } from './sandbox-blocked-checker.js';
import type { ToolExitCode } from '@/core/contracts/tool-exit-code.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Builds direct JSON or raw-stdout pipe results for a command report. */
export class BuildCommandResult implements CommandResultBuilder {
  private readonly builders: {
    readonly blocked: Ro<SandboxBlockedChecker>;
    readonly body: Ro<CommandBodyBuilder>;
    readonly metadata: Ro<CommandMetadataBuilder>;
  };

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor(
    metadata: Ro<CommandMetadataBuilder>,
    body: Ro<CommandBodyBuilder>,
    blocked: Ro<SandboxBlockedChecker>,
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
      metadata,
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
      metadata,
      BuildCommandResult.exitCode(outcome),
    );
  }
}
