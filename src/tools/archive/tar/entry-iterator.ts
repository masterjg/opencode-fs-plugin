import * as tar from 'tar-stream';
import type { Buf } from '@/core/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Iterates buffered tar archive entries with abort checks and normalization.
 */
export class EntryIterator {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  /**
   * Handles the walk operation.
   *
   * @param ctx The ctx input.
   * @param buffer The buffer input.
   * @param visit The visit input.
   */
  public readonly walk: (
    ctx: Ro<RunContext>,
    buffer: Buf,
    visit: (header: Ro<tar.Header>, data: Buf) => void | Promise<void>,
  ) => Promise<void> = async (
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
