import * as path from 'node:path';
import type { ArchivePathGranting } from './archive-path-granting.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Asserts permission entries for archive input and output paths. */
export class ArchivePathPermissionGranter implements ArchivePathGranting {
  private readonly nodePath: typeof path = path;

  public async grant(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): Promise<void> {
    await ctx.permission.assert([{
      boundary: this.nodePath.dirname(target.full),
      target,
    }]);
  }
}
