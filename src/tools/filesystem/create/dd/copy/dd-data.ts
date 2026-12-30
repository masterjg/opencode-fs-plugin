import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Budget as DdCopyBudget } from '@/tools/filesystem/create/dd/copy/budget.js';
import type { Result as DdCopyResult } from '@/tools/filesystem/create/dd/copy/result.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

type OpenedFile = Awaited<ReturnType<RunContext['runtime']['fs']['open']>>;

/**
 * Copies dd block budgets and reads block-aligned file chunks.
 */
export class DdData {
  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly signalChecker: AbortSignalChecking = new FsAbortSignalChecker();

  /**
   * Copies chunks from a source according to skip and count budgets.
   *
   * @param source The source input.
   * @param budget The budget input.
   * @param signal The signal input.
   * @returns The resulting value.
   */
  public async copy(
    source: Ro<AsyncIterable<Buffer>>,
    budget: Ro<DdCopyBudget>,
    signal: Ro<AbortSignal>,
  ): Promise<DdCopyResult> {
    const chunks: Buffer[] = [];
    let skipped: number = CollectionSizes.empty;
    let copied: number = CollectionSizes.empty;
    for await (const chunk of source) {
      this.signalChecker.check(signal);
      let data: Buffer = chunk;
      if (skipped < budget.skipBytes) {
        const drop: number = Math.min(budget.skipBytes - skipped, data.length);
        skipped += drop;
        data = data.subarray(drop);
      }
      if (data.length === CollectionSizes.empty) {
        continue;
      }
      const remaining: number = budget.maxBytes - copied;
      data = data.length > remaining ? data.subarray(SequenceIndexes.first, remaining) : data;
      chunks.push(data);
      copied += data.length;
      if (copied >= budget.maxBytes) {
        break;
      }
    }
    return { chunks, copied };
  }

  /**
   * Yields block-aligned chunks from one opened input file.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param block The block input.
   * @yields The generated value.
   */
  public async *fileChunks(
    ctx: Ro<RunContext>,
    full: string,
    block: number,
  ): AsyncGenerator<Buffer> {
    let handle: OpenedFile | undefined;
    try {
      const reader = await this.calls.run(
        async (): Promise<OpenedFile> => await ctx.runtime.fs.open(full, 'r'),
      );
      handle = reader;
      yield *this.readChunks(
        ctx,
        reader,
        block,
        SequenceIndexes.first,
      );
    } finally {
      await handle?.close();
    }
  }

  /**
   * Reads the chunks.
   *
   * @param ctx The ctx input.
   * @param handle The handle input.
   * @param block The block input.
   * @param position The position input.
   * @yields The generated value.
   */
  private async *readChunks(
    ctx: Ro<RunContext>,
    handle: Ro<OpenedFile>,
    block: number,
    position: number,
  ): AsyncGenerator<Buffer> {
    const buffer: Buffer = Buffer.alloc(block);
    const result: { readonly bytesRead: number } = await this.calls.run(
      async (): Promise<{ readonly bytesRead: number }> => await handle.read(
        buffer,
        SequenceIndexes.first,
        block,
        position,
      ),
    );
    if (result.bytesRead === CollectionSizes.empty) {
      return;
    }
    yield buffer.subarray(SequenceIndexes.first, result.bytesRead);
    yield *this.readChunks(
      ctx,
      handle,
      block,
      position + result.bytesRead,
    );
  }
}
