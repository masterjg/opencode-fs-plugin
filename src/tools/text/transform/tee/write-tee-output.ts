import type { Buf } from '@/core/support/readonly/buf.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Writer as OutputWriter } from '@/core/fs/output/writer.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeOutputWriterFactory } from '../../../../core/fs/output/safe-output-writer-factory.js';

const OCTAL_666 = 0o666;

/** Resolves, authorizes, and writes tee output data through safe output handles. */
export class WriteTeeOutput {
  private readonly factory: SafeOutputWriterFactory;

  private readonly zero: number = Digits.zero;

  public constructor(factory: SafeOutputWriterFactory = new SafeOutputWriterFactory()) {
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
