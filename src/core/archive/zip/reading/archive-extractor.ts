import { NormalizingArchiveDirectoryMaker } from '@/core/archive/extraction/normalizing-archive-directory-maker.js';
import { PlannedExtractionRunner } from '@/core/archive/extraction/planned-extraction-runner.js';

import type { PlannedZipEntry } from '@/core/archive/zip/writing/planned-zip-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Contents as ZipContents } from '@/core/archive/zip/reading/contents.js';

import {
  EntryStreamMaterializer as ZipEntryStreamMaterializer,
} from '@/core/archive/zip/writing/entry-stream-materializer.js';

/** Extracts planned ZIP entries with materialization and directory modes. */
export class ArchiveExtractor {
  private readonly directories: NormalizingArchiveDirectoryMaker = new NormalizingArchiveDirectoryMaker();

  private readonly extraction: PlannedExtractionRunner = new PlannedExtractionRunner();

  private readonly materializer: ZipEntryStreamMaterializer = new ZipEntryStreamMaterializer();

  public readonly extract: (
    ctx: Ro<RunContext>,
    zip: Ro<ZipContents>,
    rootTarget: ResolvedTarget,
    planned: readonly Ro<PlannedZipEntry>[],
  ) => Promise<string[]> = async (
    ctx,
    zip,
    rootTarget,
    planned,
  ): Promise<string[]> => await this.extraction.run(ctx, {
    modeOf: (item: Ro<PlannedZipEntry>): number => item.mode,
    nameOf: (item: Ro<PlannedZipEntry>): string => item.name,
    plan: async (item: Ro<PlannedZipEntry>): Promise<PlannedZipEntry> => await Promise.resolve(item),
    prepare: async (): Promise<void> => await this.prepare(ctx, rootTarget.full),
    root: rootTarget,
    sources: planned,
    write: async (item: Ro<PlannedZipEntry>): Promise<void> => {
      await this.materializer.materialize(
        ctx,
        zip,
        item,
      );
    },
  });

  private async prepare(ctx: Ro<RunContext>, root: string): Promise<void> {
    await this.directories.make(ctx, root);
  }
}
