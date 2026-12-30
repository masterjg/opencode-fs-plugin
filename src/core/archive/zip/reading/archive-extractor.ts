import { NormalizingArchiveDirectoryMaker } from '@/core/archive/extraction/normalizing-archive-directory-maker.js';
import { PlannedExtractionRunner } from '@/core/archive/extraction/planned-extraction-runner.js';
import type { PlannedZipEntry } from '@/core/archive/zip/writing/planned-zip-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Contents as ZipContents } from '@/core/archive/zip/reading/contents.js';
import {
  EntryStreamMaterializer as ZipEntryStreamMaterializer,
} from '@/core/archive/zip/writing/entry-stream-materializer.js';

/**
 * Extracts planned ZIP entries with materialization and directory modes.
 */
export class ArchiveExtractor {
  private readonly directories: NormalizingArchiveDirectoryMaker = new NormalizingArchiveDirectoryMaker();

  private readonly extraction: PlannedExtractionRunner = new PlannedExtractionRunner();

  private readonly materializer: ZipEntryStreamMaterializer = new ZipEntryStreamMaterializer();

  /**
   * Handles the extract operation.
   *
   * @param ctx The ctx input.
   * @param zip The zip input.
   * @param rootTarget The root target input.
   * @param planned The planned input.
   * @returns The resulting value.
   */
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
    /**
     * Handles the mode of operation.
     *
     * @param item The item input.
     * @returns The resulting value.
     */
    modeOf: (item: Ro<PlannedZipEntry>): number => item.mode,

    /**
     * Handles the name of operation.
     *
     * @param item The item input.
     * @returns The resulting value.
     */
    nameOf: (item: Ro<PlannedZipEntry>): string => item.name,

    /**
     * Handles the plan operation.
     *
     * @param item The item input.
     * @returns The resulting value.
     */
    plan: async (item: Ro<PlannedZipEntry>): Promise<PlannedZipEntry> => await Promise.resolve(item),

    /**
     * Prepares the configured value.
     */
    prepare: async (): Promise<void> => await this.prepare(ctx, rootTarget.full),
    root: rootTarget,
    sources: planned,

    /**
     * Writes the configured value.
     *
     * @param item The item input.
     */
    write: async (item: Ro<PlannedZipEntry>): Promise<void> => {
      await this.materializer.materialize(
        ctx,
        zip,
        item,
      );
    },
  });

  /**
   * Prepares the configured value.
   *
   * @param ctx The ctx input.
   * @param root The root input.
   */
  private async prepare(ctx: Ro<RunContext>, root: string): Promise<void> {
    await this.directories.make(ctx, root);
  }
}
