import type * as yauzl from 'yauzl';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { RelativeLinkTargetChecker } from '@/core/archive/checks/relative-link-target-checker.js';
import type { Ro } from '@/core/readonly/ro.js';
import { ValidateZipEntryOpener } from '@/core/archive/zip/reading/validate-zip-entry-opener.js';

/**
 * Reads ZIP symlink targets and rejects unsafe link destinations.
 */
export class LinkTargetReader {
  private readonly guard: RelativeLinkTargetChecker;

  private readonly opener: ValidateZipEntryOpener;

  private readonly reader: BufferedStreamReader;

  /**
   * Creates the link target reader instance.
   *
   * @param opener The opener input.
   * @param reader The reader input.
   * @param guard The guard input.
   */
  public constructor(
    opener: ValidateZipEntryOpener = new ValidateZipEntryOpener(),
    reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer()),
    guard: RelativeLinkTargetChecker = new RelativeLinkTargetChecker(),
  ) {
    this.guard = guard;
    this.opener = opener;
    this.reader = reader;
  }

  /**
   * Reads the configured value.
   *
   * @param file The file input.
   * @param entry The entry input.
   * @returns The resulting value.
   */
  public async read(file: Ro<yauzl.ZipFile>, entry: Ro<yauzl.Entry>): Promise<string> {
    const stream: AsyncIterable<Buffer> = await this.opener.open(file, entry);
    const linkname: string = (await this.reader.collect(stream)).toString('utf8');
    this.guard.check(linkname);
    return linkname;
  }
}
