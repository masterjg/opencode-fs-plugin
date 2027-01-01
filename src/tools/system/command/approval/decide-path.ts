import * as path from 'node:path';
import type * as Procage from 'procage';
import { AbortPromise } from '@/core/runtime/abort/abort-promise.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { PathDecider } from '@/tools/system/command/approval/path-decider.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';
import { TimeUnits } from '@/core/time-units.js';

const ALLOW: boolean = true;

const DECIDE_TIMEOUT_MS = TimeUnits.millisecondsPerMinute;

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
   * @param boundary The boundary input.
   */
  private static async assert(
    ctx: Ro<RunContext>,
    open: Ro<Procage.PathRequest>,
    boundary: string,
  ): Promise<void> {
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
   * Decides one boundary, denying when the permission assertion does not
   * settle within the decide timeout so unanswered asks cannot stall opens.
   *
   * @param ctx The ctx input.
   * @param open The open input.
   * @param boundary The boundary input.
   * @param allowed The allowed input.
   * @param timeoutMs The timeout ms input.
   * @returns True when the open is allowed.
   */
  private static async decide(
    ctx: Ro<RunContext>,
    open: Ro<Procage.PathRequest>,
    boundary: string,
    allowed: boolean,
    timeoutMs: number,
  ): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timeout: Promise<boolean> = new Promise<boolean>((resolve: (value: boolean) => void): void => {
      timer = ctx.runtime.setTimeout((): void => resolve(!allowed), timeoutMs);
    });
    const assertion: Promise<boolean> = DecidePath.assert(
      ctx,
      open,
      boundary,
    ).then(
      (): boolean => allowed,
      (): boolean => !allowed,
    );
    const aborted: Promise<boolean> = AbortPromise.wait(ctx.signal).then((): boolean => !allowed);
    try {
      return await Promise.race([
        assertion,
        timeout,
        aborted,
      ]);
    } finally {
      ctx.runtime.clearTimeout(timer);
    }
  }

  /**
   * Creates the configured value.
   *
   * @param ctx The ctx input.
   * @param decideTimeoutMs The decide timeout ms input.
   * @returns The resulting value.
   */
  public create(ctx: Ro<RunContext>, decideTimeoutMs: number = DECIDE_TIMEOUT_MS): PathDecider {
    const allow: boolean = this.allow;
    const decisions: Map<string, Promise<boolean>> = new Map<string, Promise<boolean>>();
    return async (open: Ro<Procage.PathRequest>): Promise<boolean> => {
      if (ctx.sandbox.isWithin(open.path)) {
        return allow;
      }
      const boundary: string = await DecidePath.boundary(ctx, open);
      const cached: Promise<boolean> | undefined = decisions.get(boundary);
      if (typeof cached !== 'undefined') {
        return await cached;
      }
      const decision: Promise<boolean> = DecidePath.decide(
        ctx,
        open,
        boundary,
        allow,
        decideTimeoutMs,
      );
      decisions.set(boundary, decision);
      const result: boolean = await decision;
      if (result === allow) {
        decisions.delete(boundary);
      }
      return result;
    };
  }
}
