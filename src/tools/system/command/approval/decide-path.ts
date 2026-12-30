import * as path from 'node:path';
import type * as Procage from 'procage';
import { NO_VALUE } from '@/core/no-value.js';
import type { PathDecider } from '@/tools/system/command/approval/path-decider.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

const ALLOW: boolean = true;

/**
 * Decides ungranted file opens through the external-directory permission gate.
 */
export class DecidePath {
  private readonly allow: boolean = ALLOW;

  /**
   * Asserts the configured value.
   *
   * @param ctx The ctx input.
   * @param open The open input.
   */
  private static async assert(ctx: Ro<RunContext>, open: Ro<Procage.PathRequest>): Promise<void> {
    if (ctx.sandbox.isWithin(open.path)) {
      return;
    }
    const boundary: string = await DecidePath.boundary(ctx, open);
    const target: ResolvedTarget = {
      full: open.path,
      outside: true,
      realAncestor: open.path,
      requested: open.path,
    };
    const entry: PermissionEntry = { boundary, target };
    await ctx.permission.assertExternal([entry]);
  }

  /**
   * Handles the boundary operation.
   *
   * @param ctx The ctx input.
   * @param open The open input.
   * @returns The resulting value.
   */
  private static async boundary(ctx: Ro<RunContext>, open: Ro<Procage.PathRequest>): Promise<string> {
    if (open.creates) {
      return path.dirname(open.path);
    }
    const stats: Stats | undefined = await ctx.runtime.fs.stat(open.path).catch((): undefined => NO_VALUE);
    const directory: boolean = typeof stats !== 'undefined' && stats.isDirectory();
    return directory ? open.path : path.dirname(open.path);
  }

  /**
   * Creates the configured value.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  public create(ctx: Ro<RunContext>): PathDecider {
    const allow: boolean = this.allow;
    return async (open: Ro<Procage.PathRequest>): Promise<boolean> => {
      try {
        await DecidePath.assert(ctx, open);
        return allow;
      } catch {
        return !allow;
      }
    };
  }
}
