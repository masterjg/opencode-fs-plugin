import type { Buf } from '@/core/support/readonly/buf.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Writer as OutputWriter } from '@/core/fs/output/writer.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeOutputWriterFactory } from '../../../../core/fs/output/safe-output-writer-factory.js';

const DEFAULT_OUTPUT_MODE = 0o666;

/** Resolves, authorizes, and writes tee output data through safe output handles. */
export class WriteTeeOutput {
  private readonly factory: SafeOutputWriterFactory;

  public constructor(factory: SafeOutputWriterFactory = new SafeOutputWriterFactory()) {
    this.factory = factory;
  }

  private static async assertTargets(
    ctx: Ro<RunContext>,
    writer: Ro<OutputWriter>,
    targets: readonly ResolvedTarget[],
  ): Promise<void> {
    if (targets.length > CollectionSizes.empty) {
      await ctx.permission.assert(targets.map(
        (target: Ro<ResolvedTarget>): PermissionEntry => WriteTeeOutput.permissionEntry(writer, target),
      ));
    }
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
    await WriteTeeOutput.assertTargets(
      ctx,
      writer,
      targets,
    );
    await ctx.tasks.eachSequential(targets, async (target: Ro<ResolvedTarget>): Promise<void> => {
      await writer.write(
        target.full,
        data,
        {
          append,
          mode: DEFAULT_OUTPUT_MODE,
          signal: ctx.signal,
        },
      );
    });
  }
}
