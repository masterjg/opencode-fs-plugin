import type { Buf } from '@/core/support/readonly/buf.js';
import type { OutputWriter } from '@/core/fs/output/output-writer.js';
import type { OutputWriterFactory } from '../../core/fs/output/output-writer-factory.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeOutputWriterFactory } from '../../core/fs/output/safe-output-writer-factory.js';
import type { TeeOutputWriting } from './tee-output-writing.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OCTAL_666 = 0o666;

/** Resolves, authorizes, and writes tee output data through safe output handles. */
export class WriteTeeOutput implements TeeOutputWriting {
  private readonly factory: Ro<OutputWriterFactory>;

  private readonly zero: number = ZERO;

  public constructor(factory: Ro<OutputWriterFactory> = new SafeOutputWriterFactory()) {
    this.factory = factory;
  }

  private static permissionEntry(writer: Ro<OutputWriter>, target: Ro<ResolvedTarget>): PermissionEntry {
    return {
      boundary: writer.boundary(target.full),
      target,
    };
  }

  /** Writes data to every authorized output path, optionally appending. */
  public async run(
    ctx: Ro<RunContext>,
    paths: readonly string[],
    data: Buf,
    append: boolean,
  ): Promise<void> {
    const writer: OutputWriter = this.factory.create(ctx.runtime);
    const targets: ResolvedTarget[] = await ctx.tasks.map({
      items: paths,
      mapper: async (requested: string): Promise<ResolvedTarget> => await writer.resolve(ctx.sandbox, requested),
      signal: ctx.signal,
    });
    if (targets.length > this.zero) {
      await ctx.permission.assert(targets.map(
        (target: Ro<ResolvedTarget>): PermissionEntry => WriteTeeOutput.permissionEntry(writer, target),
      ));
    }
    await ctx.tasks.eachSequential(targets, async (target: Ro<ResolvedTarget>): Promise<void> => {
      await writer.write(
        target.full,
        data,
        {
          append,
          mode: OCTAL_666,
          signal: ctx.signal,
        },
      );
    });
  }
}
