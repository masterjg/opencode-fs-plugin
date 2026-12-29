import type { Result as BaseCommandResult } from '../execution/result.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CommandBody as BuildCommandBody } from './command-body.js';
import type { CommandMetadata as BuildCommandMetadata } from './command-metadata.js';
import type { Body as CommandBody } from '../surface/body.js';
import type { Metadata as CommandMetadata } from '../surface/metadata.js';
import type { Report as CommandReport } from '../execution/report.js';
import type { ResultBuilder as CommandResultBuilder } from '../execution/result-builder.js';
import type { ExecOutcome } from '../execution/exec-outcome.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import type { IsSandboxBlocked } from '../surface/is-sandbox-blocked.js';
import { JsonFormatting } from '@/tools/system/shared/json-formatting.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ExitCode as ToolExitCode } from '@/core/contracts/tool/exit-code.js';

/** Builds direct JSON or raw-stdout pipe results for a command report. */
export class CommandResult implements CommandResultBuilder {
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
    return outcome.exitCode === ExitCodes.success ? ExitCodes.success : ExitCodes.failure;
  }

  private static pipedResult(
    outcome: Ro<ExecOutcome>,
    metadata: Ro<CommandMetadata>,
  ): BaseCommandResult {
    return {
      exitCode: CommandResult.exitCode(outcome),
      metadata: { ...metadata },
      stderr: outcome.stderr.toString('utf8'),
      stdout: outcome.stdout,
    };
  }

  public build(report: Ro<CommandReport>): BaseCommandResult {
    const outcome: Ro<ExecOutcome> = report.attempt.outcome;
    const sandboxBlocked: boolean = this.builders.blocked.blocked(outcome);
    const metadata: CommandMetadata = this.builders.metadata.build(
      report,
      outcome,
      sandboxBlocked,
    );
    if (report.io.piped ?? false) {
      return CommandResult.pipedResult(outcome, metadata);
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
        JsonFormatting.prettyIndent,
      ),
      { ...metadata },
      CommandResult.exitCode(outcome),
    );
  }
}
