
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FileSystemArchiveMaterializer } from '@/core/archive/extraction/file-system-archive-materializer.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { PlannedZipEntry } from '@/core/archive/zip/writing/planned-zip-entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ValidateZipEntryOpener } from '@/core/archive/zip/reading/validate-zip-entry-opener.js';
import type { Contents as ZipContents } from '@/core/archive/zip/reading/contents.js';

/**
 * Reads ZIP entry payloads and materializes their filesystem entries.
 */
export class EntryStreamMaterializer {
  private readonly materializer: FileSystemArchiveMaterializer = new FileSystemArchiveMaterializer();

  private readonly opener: ValidateZipEntryOpener = new ValidateZipEntryOpener();

  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  /**
   * Handles the materialize operation.
   *
   * @param ctx The ctx input.
   * @param zip The zip input.
   * @param item The item input.
   */
  public async materialize(
    ctx: Ro<RunContext>,
    zip: Ro<ZipContents>,
    item: Ro<PlannedZipEntry>,
  ): Promise<void> {
    const data: Buffer | undefined = item.kind === 'file'
      ? await this.reader.collect(await this.opener.open(zip.file, item.entry))
      : NO_VALUE;
    await this.materializer.materialize(ctx, {
      data,
      kind: item.kind,
      linkname: item.linkname,
      mode: item.mode,
      target: item.target,
    });
  }
}
