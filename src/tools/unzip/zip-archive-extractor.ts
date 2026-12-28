import type { ArchiveDirectoryCreating } from '@/core/archive/archive-directory-creating.js';
import type { ArchiveExtractionRunning } from '@/core/archive/archive-extraction-running.js';
import { NormalizingArchiveDirectoryMaker } from '@/core/archive/normalizing-archive-directory-maker.js';
import { PlannedExtractionRunner } from '@/core/archive/planned-extraction-runner.js';
import type { PlannedZipEntry } from '@/core/archive/zip/planned-zip-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipArchiveExtracting } from './zip-archive-extracting.js';
import type { ZipEntryMaterializing } from '@/core/archive/zip/zip-entry-materializing.js';
import { ZipEntryStreamMaterializer } from '@/core/archive/zip/zip-entry-stream-materializer.js';

/** Extracts planned ZIP entries with materialization and directory modes. */
export class ZipArchiveExtractor implements ZipArchiveExtracting {
  private readonly directories: Ro<ArchiveDirectoryCreating> = new NormalizingArchiveDirectoryMaker();

  private readonly extraction: Ro<ArchiveExtractionRunning> = new PlannedExtractionRunner();

  private readonly materializer: Ro<ZipEntryMaterializing> = new ZipEntryStreamMaterializer();

  public readonly extract: ZipArchiveExtracting['extract'] = async (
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
