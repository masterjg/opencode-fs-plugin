import * as path from 'node:path';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipPathGranting } from './zip-path-granting.js';

/** Asserts permission entries for ZIP output and input paths. */
export class ZipPathPermissionGranter implements ZipPathGranting {
  private readonly nodePath: typeof path = path;

  public async grant(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): Promise<void> {
    await ctx.permission.assert([{
      boundary: this.nodePath.dirname(target.full),
      target,
    }]);
  }
}
