/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import type { FsErrorNormalizing } from '@/tools/shared/archive/fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from '@/tools/shared/archive/with-fs-errors.js';
import { PlannedExtractionRunner } from '@/tools/shared/archive/run-archive-extraction.js';
import type { PlannedZipEntry } from '@/tools/shared/zip/planned-zip-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipArchiveExtracting } from './zip-archive-extracting.js';
import type { ZipContents } from '@/tools/shared/zip/zip-contents.js';
import type { ZipEntryMaterializing } from '@/tools/shared/zip/zip-entry-materializing.js';
import { ZipEntryStreamMaterializer } from '@/tools/shared/zip/extract-zip-entry.js';

/** Extracts planned ZIP entries with materialization and directory modes. */
export class ZipArchiveExtractor implements ZipArchiveExtracting {
  private readonly fs: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner();

  private readonly materializer: Ro<ZipEntryMaterializing> = new ZipEntryStreamMaterializer();

  public async extract(
    ctx: Ro<RunContext>,
    zip: ZipContents,
    rootTarget: ResolvedTarget,
    planned: readonly PlannedZipEntry[],
  ): Promise<string[]> {
    const extraction: PlannedExtractionRunner = new PlannedExtractionRunner();
    return await extraction.run(ctx, {
      modeOf: (item: PlannedZipEntry): number => item.mode,
      nameOf: (item: PlannedZipEntry): string => item.name,
      plan: async (item: PlannedZipEntry): Promise<PlannedZipEntry> => await Promise.resolve(item),
      prepare: async (): Promise<void> => await this.prepare(ctx, rootTarget.full),
      root: rootTarget,
      sources: planned,
      write: async (item: PlannedZipEntry): Promise<void> => {
        await this.materializer.materialize(
          ctx,
          zip,
          item,
        );
      },
    });
  }

  private async prepare(ctx: Ro<RunContext>, root: string): Promise<void> {
    await this.fs.run(
      async (): Promise<unknown> => await ctx.runtime.fs.mkdir(root, { recursive: true }),
    );
  }
}
