import * as path from 'node:path';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TarPathGranting } from './tar-path-granting.js';

/** Asserts permission entries for tar input and output paths. */
export class TarPathPermissionGranter implements TarPathGranting {
  private readonly nodePath: typeof path = path;

  public async grant(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): Promise<void> {
    await ctx.permission.assert([{
      boundary: this.nodePath.dirname(target.full),
      target,
    }]);
  }
}
