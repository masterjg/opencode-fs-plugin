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
import {
  ONE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { type RunContext, textResult } from '../core/types.js';
import { blockedHint } from './command-policy.js';
import type { DeepReadonly } from '../core/readonly.js';

export const filterViolations = function filterViolations(violations: DeepReadonly<readonly Violation[]>): Violation[] {
  return violations.filter((violation: DeepReadonly<Violation>): boolean => {
    if (violation.operation === 'network-outbound') {
      return true;
    }
    if (violation.target?.startsWith('/') ?? false) {
      return true;
    }
    return (/AF_INET|AF_INET6/u).test(violation.target ?? '');
  });
};
export const isSandboxBlocked = function isSandboxBlocked(outcome: DeepReadonly<ExecOutcome>): boolean {
  if (outcome.violations.length > ZERO) {
    return true;
  }
  if (outcome.exitCode === ZERO) {
    return false;
  }
  return (/EACCES|EPERM|EROFS|Permission denied|Read-only file system/iu).test(outcome.stderr.toString('utf8'));
};
export const commandResult = function commandResult({
  io,
  attempt,
  network,
  invocation,
}: DeepReadonly<CommandReport>): CommandResult {
  const command: string = invocation.command;
  const args: readonly string[] = invocation.args;
  const outcome: DeepReadonly<ExecOutcome> = attempt.outcome;
  const sandboxBlocked: boolean = isSandboxBlocked(outcome);
  const metadata: CommandMetadata = {
    aborted: outcome.aborted,
    args,
    command,
    exitCode: outcome.exitCode,
    network: attempt.mode === 'proxy',
    networkHosts: [...network.resources],
    networkMode: attempt.mode,
    sandboxBlocked,
    signal: outcome.signal,
    timedOut: outcome.timedOut,
    violations: outcome.violations.length,
    ...typeof attempt.reason === 'undefined' ? {} : { networkReason: attempt.reason },
    externalPaths: network.approved.map((entry: DeepReadonly<ApprovedPath>): string => entry.full),
  };
  if (io.piped ?? false) {
    return {
      exitCode: outcome.exitCode === ZERO ? ZERO : ONE,
      metadata,
      stderr: outcome.stderr.toString('utf8'),
      stdout: outcome.stdout,
    };
  }
  const body: CommandBody = {
    ...metadata,
    stderr: outcome.stderr.toString('utf8'),
    stdout: outcome.stdout.toString('utf8'),
    violations: outcome.violations,
    ...sandboxBlocked ? { hint: blockedHint(attempt.mode) } : {},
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
export const discoverExternalPaths = function discoverExternalPaths(
  ctx: DeepReadonly<RunContext>,
  outcome: DeepReadonly<ExecOutcome>,
): string[] {
  const found: Set<string> = new Set<string>();
  for (const violation of outcome.violations) {
    // Only a structured `file-write-*` denial may become a write grant.
    if (!violation.operation.startsWith('file-write-')) {
      continue;
    }
    const target: string | null | undefined = violation.target;
    if (typeof target === 'undefined' || target === null || !target.startsWith('/')) {
      continue;
    }
    found.add(target);
  }

  /*
   * Only structured violation targets are grant candidates. The child controls
   * Stdout and stderr, so a path printed there (even next to an EACCES string)
   * Must never widen the permission boundary.
   */
  const root: string = ctx.sandbox.root;
  return [...found]
    .map((candidate: string): string => path.resolve(candidate))
    .map((candidate: string): string => candidate.replace(/\/\*+$/u, ''))
    .filter((candidate: string): boolean => candidate !== root && !candidate.startsWith(`${root}${path.sep}`))
    .filter(
      (
        candidate: string,
        index: number,
        all: DeepReadonly<string[]>,
      ): boolean => all.indexOf(candidate) === index,
    );
};
