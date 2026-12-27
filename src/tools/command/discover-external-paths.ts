import * as path from 'node:path';
import type { ExecOutcome } from './exec-outcome.js';
import type { ExternalPathDiscovery } from './external-path-discovery.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const ABSOLUTE_PREFIX = '/';
const FILE_WRITE_PREFIX = 'file-write-';
const TRAILING_STARS: RegExp = /\/\*+$/u;

/** Discovers deduplicated external write violation paths outside the sandbox. */
export class DiscoverExternalPaths implements ExternalPathDiscovery {
  private readonly separator: string = path.sep;

  private static collectTargets(outcome: Ro<ExecOutcome>): string[] {
    const found: Set<string> = new Set<string>();
    for (const violation of outcome.violations) {
      if (!violation.operation.startsWith(FILE_WRITE_PREFIX)) {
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
