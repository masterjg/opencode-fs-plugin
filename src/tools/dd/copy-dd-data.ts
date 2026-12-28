import type { AbortSignalChecking } from '@/core/runtime/abort/abort-signal-checking.js';
import type { DdCopyBudget } from './dd-copy-budget.js';
import type { DdCopyResult } from './dd-copy-result.js';
import type { DdDataCopying } from './dd-data-copying.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ZERO } from '@/core/support/numbers/zero.js';

type OpenedFile = Awaited<ReturnType<RunContext['runtime']['fs']['open']>>;

/** Copies dd block budgets and reads block-aligned file chunks. */
export class CopyDdData implements DdDataCopying {
  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly signalChecker: AbortSignalChecking = new FsAbortSignalChecker();

  private readonly zero: number = ZERO;

  /** Copies chunks from a source according to skip and count budgets. */
  public async copy(
    source: Ro<AsyncIterable<Buffer>>,
    budget: Ro<DdCopyBudget>,
    signal: Ro<AbortSignal>,
  ): Promise<DdCopyResult> {
    const chunks: Buffer[] = [];
    let skipped: number = this.zero;
    let copied: number = this.zero;
    for await (const chunk of source) {
      this.signalChecker.check(signal);
      let data: Buffer = chunk;
      if (skipped < budget.skipBytes) {
        const drop: number = Math.min(budget.skipBytes - skipped, data.length);
        skipped += drop;
        data = data.subarray(drop);
      }
      if (data.length === this.zero) {
        continue;
      }
      const remaining: number = budget.maxBytes - copied;
      data = data.length > remaining ? data.subarray(this.zero, remaining) : data;
      chunks.push(data);
      copied += data.length;
      if (copied >= budget.maxBytes) {
        break;
      }
    }
    return { chunks, copied };
  }

  /** Yields block-aligned chunks from one opened input file. */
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
        this.zero,
      );
    } finally {
      await handle?.close();
    }
  }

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
        this.zero,
        block,
        position,
      ),
    );
    if (result.bytesRead === this.zero) {
      return;
    }
    yield buffer.subarray(this.zero, result.bytesRead);
    yield *this.readChunks(
      ctx,
      handle,
      block,
      position + result.bytesRead,
    );
  }
}
