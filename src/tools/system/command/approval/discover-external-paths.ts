import * as path from 'node:path';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const ABSOLUTE_PREFIX = '/';

const WRITE_KIND = 'write';

const TRAILING_STARS: RegExp = /\/\*+$/u;

/**
 * Discovers deduplicated external write violation paths outside the sandbox.
 */
export class DiscoverExternalPaths {
  private readonly separator: string = path.sep;

  /**
   * Collects the targets.
   *
   * @param outcome The outcome input.
   * @returns The resulting value.
   */
  private static collectTargets(outcome: Ro<ExecOutcome>): string[] {
    const found: Set<string> = new Set<string>();
    for (const violation of outcome.violations) {
      if (violation.kind !== WRITE_KIND) {
        continue;
      }
      const target: string | null = violation.target;
      if (target === null || !target.startsWith(ABSOLUTE_PREFIX)) {
        continue;
      }
      found.add(target);
    }
    return [...found];
  }

  /**
   * Handles the discover operation.
   *
   * @param ctx The ctx input.
   * @param outcome The outcome input.
   * @returns The resulting value.
   */
  public discover(ctx: Ro<RunContext>, outcome: Ro<ExecOutcome>): string[] {
    const root: string = ctx.sandbox.root;
    const discovered: Set<string> = new Set<string>();
    for (const target of DiscoverExternalPaths.collectTargets(outcome)) {
      const resolved: string = path.resolve(target).replace(TRAILING_STARS, '');
      if (resolved === root || resolved.startsWith(`${root}${this.separator}`)) {
        continue;
      }
      discovered.add(resolved);
    }
    return [...discovered];
  }
}
