import type { ApprovedPath } from '../approval/approved-path.js';
import type { Metadata as BaseCommandMetadata } from '../surface/metadata.js';

import type { Report as CommandReport } from '../execution/report.js';
import type { ExecOutcome } from '../execution/exec-outcome.js';
import type { Mode as NetworkMode } from '../network/mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const PROXY_MODE: NetworkMode = 'proxy';

/** Builds structured command result metadata from one report. */
export class CommandMetadata {
  private readonly proxyMode: NetworkMode = PROXY_MODE;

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
