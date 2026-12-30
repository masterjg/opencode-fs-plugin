import type { ApprovedPath } from '@/tools/system/command/approval/approved-path.js';
import type { Metadata as BaseCommandMetadata } from '@/tools/system/command/surface/metadata.js';
import type { Report as CommandReport } from '@/tools/system/command/execution/report.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { Mode as NetworkMode } from '@/tools/system/command/network/mode.js';
import type { Ro } from '@/core/readonly/ro.js';

const PROXY_MODE: NetworkMode = 'proxy';

/**
 * Builds structured command result metadata from one report.
 */
export class CommandMetadata {
  private readonly proxyMode: NetworkMode = PROXY_MODE;

  /**
   * Builds the configured value.
   *
   * @param report The report input.
   * @param outcome The outcome input.
   * @param sandboxBlocked The sandbox blocked input.
   * @returns The resulting value.
   */
  public build(
    report: Ro<CommandReport>,
    outcome: Ro<ExecOutcome>,
    sandboxBlocked: boolean,
  ): BaseCommandMetadata {
    const metadata: BaseCommandMetadata = {
      aborted: outcome.aborted,
      args: report.invocation.args,
      command: report.invocation.command,
      exitCode: outcome.exitCode,
      externalPaths: report.network.approved.map((entry: Ro<ApprovedPath>): string => entry.full),
      network: report.attempt.mode === this.proxyMode,
      networkHosts: [...report.network.resources],
      networkMode: report.attempt.mode,
      sandboxBlocked,
      signal: outcome.signal,
      timedOut: outcome.timedOut,
      violations: outcome.violations.length,
    };
    if (typeof report.attempt.reason === 'undefined') {
      return metadata;
    }
    return {
      ...metadata,
      networkReason: report.attempt.reason,
    };
  }
}
