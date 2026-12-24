import * as path from 'node:path';
import type {
  ApprovedPath,
  CommandBody,
  CommandMetadata,
  CommandReport,
  CommandResult,
  ExecOutcome,
  Violation,
} from './command-types.js';
import { type Ctx, textResult } from '../core/types.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { blockedHint } from './command-policy.js';
import type { Ro } from '../core/readonly.js';
export const filterViolations = function filterViolations(violations: Ro<readonly Violation[]>): Violation[] {
  return violations.filter((violation: Ro<Violation>): boolean => {
    if (violation.operation === 'network-outbound') {
      return true;
    }
    if (violation.target?.startsWith('/') ?? false) {
      return true;
    }
    return (/AF_INET|AF_INET6/u).test(violation.target ?? '');
  });
};
export const isSandboxBlocked = function isSandboxBlocked(outcome: Ro<ExecOutcome>): boolean {
  if (outcome.violations.length > ZERO) {
    return true;
  }
  if (outcome.exitCode === ZERO) {
    return false;
  }
  return (/EACCES|EPERM|EROFS|Permission denied|Read-only file system/iu).test(outcome.stderr.toString('utf8'));
};
const buildMetadata = function buildMetadata(
  report: Extract<Exclude<Extract<Ro<CommandReport>, unknown>, never>, unknown>,
  outcome: Extract<Ro<ExecOutcome>, unknown>,
  sandboxBlocked: boolean,
): CommandMetadata {
  const { attempt, ...remainder1 } = report;
  const { invocation, network } = remainder1;
  return {
    aborted: outcome.aborted,
    args: invocation.args,
    command: invocation.command,
    exitCode: outcome.exitCode,
    network: attempt.mode === 'proxy',
    networkHosts: [...network.resources],
    networkMode: attempt.mode,
    sandboxBlocked,
    signal: outcome.signal,
    timedOut: outcome.timedOut,
    violations: outcome.violations.length,
    ...typeof attempt.reason === 'undefined' ? {} : { networkReason: attempt.reason },
    externalPaths: network.approved.map((entry: Ro<ApprovedPath>): string => entry.full),
  };
};
const pipedResult = (outcome: Ro<ExecOutcome>, metadata: Ro<CommandMetadata>): CommandResult => ({
  ...{ exitCode: outcome.exitCode === ZERO ? ZERO : ONE, metadata },
  ...{ stderr: outcome.stderr.toString('utf8'), stdout: outcome.stdout },
});
export const commandResult = function commandResult(report: Ro<CommandReport>): CommandResult {
  const outcome: Ro<ExecOutcome> = report.attempt.outcome;
  const sandboxBlocked: boolean = isSandboxBlocked(outcome);
  const metadata: CommandMetadata = buildMetadata(
    report,
    outcome,
    sandboxBlocked,
  );
  if (report.io.piped ?? false) {
    return pipedResult(outcome, metadata);
  }
  const body: CommandBody = {
    ...metadata,
    stderr: outcome.stderr.toString('utf8'),
    stdout: outcome.stdout.toString('utf8'),
    violations: outcome.violations,
    ...sandboxBlocked ? { hint: blockedHint(report.attempt.mode) } : {},
  };
  return textResult(
    JSON.stringify(
      body,
      null,
      TWO,
    ),
    metadata,
    outcome.exitCode === ZERO ? ZERO : ONE,
  );
};
export const discoverExternalPaths = function discoverExternalPaths(ctx: Ctx, outcome: Ro<ExecOutcome>): string[] {
  const found: Set<string> = new Set<string>();
  for (const violation of outcome.violations) {
    if (!violation.operation.startsWith('file-write-')) {
      continue;
    }
    const target: string | null | undefined = violation.target;
    if (typeof target === 'undefined' || target === null || !target.startsWith('/')) {
      continue;
    }
    found.add(target);
  }
  const root: string = ctx.sandbox.root;
  return [...found]
    .map((candidate: string): string => path.resolve(candidate))
    .map((candidate: string): string => candidate.replace(/\/\*+$/u, ''))
    .filter((candidate: string): boolean => candidate !== root && !candidate.startsWith(`${root}${path.sep}`))
    .filter(
      (
        candidate: string,
        index: number,
        all: Ro<string[]>,
      ): boolean => all.indexOf(candidate) === index,
    );
};
