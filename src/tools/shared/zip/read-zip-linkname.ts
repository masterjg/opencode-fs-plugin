/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import type * as yauzl from 'yauzl';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { LinkTargetChecking } from '@/tools/shared/archive/link-target-checking.js';
import { RelativeLinkTargetChecker } from '@/tools/shared/archive/assert-safe-link-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import { ValidateZipEntryOpener } from './open-zip-entry.js';
import type { ZipEntryOpening } from './zip-entry-opening.js';
import type { ZipLinkTargetReading } from './zip-link-target-reading.js';

/** Reads ZIP symlink targets and rejects unsafe link destinations. */
export class ZipLinkTargetReader implements ZipLinkTargetReading {
  private readonly guard: Ro<LinkTargetChecking>;

  private readonly opener: Ro<ZipEntryOpening>;

  private readonly reader: Ro<StreamReader>;

  public constructor(
    opener: Ro<ZipEntryOpening> = new ValidateZipEntryOpener(),
    reader: Ro<StreamReader> = new BufferedStreamReader(new ErrnoErrorNormalizer()),
    guard: Ro<LinkTargetChecking> = new RelativeLinkTargetChecker(),
  ) {
    this.guard = guard;
    this.opener = opener;
    this.reader = reader;
  }

  public async read(file: yauzl.ZipFile, entry: yauzl.Entry): Promise<string> {
    const stream: AsyncIterable<Buffer> = await this.opener.open(file, entry);
    const linkname: string = (await this.reader.collect(stream)).toString('utf8');
    this.guard.check(linkname);
    return linkname;
  }
}
