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
import { TurnDecisionCache } from '@/tools/system/command/approval/turn-decision-cache.js';

const ALLOW: boolean = true;

const PATH_DECISION_KIND = 'path';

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
   * Resolves one boundary through the turn-scoped cache when the context
   * carries session and message identity, settling allows and denials for
   * the whole turn; without identity it falls back to the per-run map, which
   * re-asserts allows and keeps denials for this run only.
   *
   * @param ctx The ctx input.
   * @param boundary The boundary input.
   * @param decisions The decisions input.
   * @param factory The factory input.
   * @param allow The allowed input.
   * @returns True when the open is allowed.
   */
  private static async cached(
    ctx: Ro<RunContext>,
    boundary: string,
    decisions: Map<string, Promise<boolean>>,
    factory: () => Promise<boolean>,
    allow: boolean,
  ): Promise<boolean> {
    const { messageID, sessionID } = ctx;
    if (typeof sessionID !== 'undefined' && typeof messageID !== 'undefined') {
      return await TurnDecisionCache.fetchOutcome(
        sessionID,
        messageID,
        PATH_DECISION_KIND,
        boundary,
        factory,
      );
    }
    const cached: Promise<boolean> | undefined = decisions.get(boundary);
    if (typeof cached !== 'undefined') {
      return await cached;
    }
    const decision: Promise<boolean> = factory();
    decisions.set(boundary, decision);
    const result: boolean = await decision;
    if (result === allow) {
      decisions.delete(boundary);
    }
    return result;
  }

  /**
   * Decides one boundary, waiting for the permission answer without a
   * timer so unanswered asks stay stopped until answered or interrupted
   * through the call signal.
   *
   * @param ctx The ctx input.
   * @param open The open input.
   * @param boundary The boundary input.
   * @param allowed The allowed input.
   * @returns True when the open is allowed.
   */
  private static async decide(
    ctx: Ro<RunContext>,
    open: Ro<Procage.PathRequest>,
    boundary: string,
    allowed: boolean,
  ): Promise<boolean> {
    /**
     * Asserts the open through the permission gate.
     *
     * @returns True when the assertion resolves.
     */
    const assertOpen = async (): Promise<boolean> => await DecidePath.assert(
      ctx,
      open,
      boundary,
    ).then(
      (): boolean => allowed,
      (): boolean => !allowed,
    );
    const assertion: Promise<boolean> = typeof ctx.pendingAsks === 'undefined'
      ? assertOpen()
      : ctx.pendingAsks.run(assertOpen);
    const aborted: Promise<boolean> = AbortPromise.wait(ctx.signal).then((): boolean => !allowed);
    return await Promise.race([
      assertion,
      aborted,
    ]);
  }

  /**
   * Creates the configured value.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  public create(ctx: Ro<RunContext>): PathDecider {
    const allow: boolean = this.allow;
    const decisions: Map<string, Promise<boolean>> = new Map<string, Promise<boolean>>();
    return async (open: Ro<Procage.PathRequest>): Promise<boolean> => {
      if (ctx.sandbox.isWithin(open.path)) {
        return allow;
      }
      const boundary: string = await DecidePath.boundary(
        ctx,
        open,
      );

      /**
       * Decides the open through the permission gate.
       *
       * @returns True when the open is allowed.
       */
      const factory = async (): Promise<boolean> => await DecidePath.decide(
        ctx,
        open,
        boundary,
        allow,
      );
      return await DecidePath.cached(
        ctx,
        boundary,
        decisions,
        factory,
        allow,
      );
    };
  }
}
