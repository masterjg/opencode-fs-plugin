import * as tar from 'tar-stream';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TarEntryWalking } from './tar-entry-walking.js';

/** Iterates buffered tar archive entries with abort checks and normalization. */
export class TarEntryIterator implements TarEntryWalking {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly reader: Ro<StreamReader> = new BufferedStreamReader(new ErrnoErrorNormalizer());

  public readonly walk: TarEntryWalking['walk'] = async (
    ctx,
    buffer,
    visit,
  ): Promise<void> => {
    const extract: tar.Extract = tar.extract();
    extract.end(buffer);
    for await (const entry of extract) {
      this.abort.check(ctx.signal);
      const pending: void | Promise<void> = visit(
        entry.header,
        await this.reader.collect(entry),
      );
      if (typeof pending !== 'undefined') {
        await pending;
      }
    }
  };
}
