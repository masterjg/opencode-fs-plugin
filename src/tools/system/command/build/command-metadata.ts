import type { ApprovedPath } from '../approval/approved-path.js';
import type { CommandMetadata } from '../surface/metadata.js';

import type { CommandReport } from '../execution/report.js';
import type { ExecOutcome } from '../execution/exec-outcome.js';
import type { NetworkMode } from '../network/mode.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const PROXY_MODE: NetworkMode = 'proxy';

/** Builds structured command result metadata from one report. */
export class BuildCommandMetadata {
  private readonly proxyMode: NetworkMode = PROXY_MODE;

  public build(
    report: Ro<CommandReport>,
    outcome: Ro<ExecOutcome>,
    sandboxBlocked: boolean,
  ): CommandMetadata {
    const metadata: CommandMetadata = {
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
