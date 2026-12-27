/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import type { ArchiveEntryMaterializing } from '@/tools/shared/archive/archive-entry-materializing.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FileSystemArchiveMaterializer } from '@/tools/shared/archive/materialize-archive-entry.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { PlannedZipEntry } from './planned-zip-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import { ValidateZipEntryOpener } from './open-zip-entry.js';
import type { ZipContents } from './zip-contents.js';
import type { ZipEntryMaterializing } from './zip-entry-materializing.js';
import type { ZipEntryOpening } from './zip-entry-opening.js';

/** Reads ZIP entry payloads and materializes their filesystem entries. */
export class ZipEntryStreamMaterializer implements ZipEntryMaterializing {
  private readonly materializer: Ro<ArchiveEntryMaterializing> = new FileSystemArchiveMaterializer();

  private readonly opener: Ro<ZipEntryOpening> = new ValidateZipEntryOpener();

  private readonly reader: Ro<StreamReader> = new BufferedStreamReader(new ErrnoErrorNormalizer());

  public async materialize(
    ctx: Ro<RunContext>,
    zip: ZipContents,
    item: PlannedZipEntry,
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
