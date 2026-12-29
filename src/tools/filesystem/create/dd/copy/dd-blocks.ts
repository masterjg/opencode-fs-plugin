import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { Buf } from '@/core/readonly/buf.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { DdData as CopyDdData } from '@/tools/filesystem/create/dd/copy/dd-data.js';
import type { Budget as DdCopyBudget } from '@/tools/filesystem/create/dd/copy/budget.js';
import type { Result as DdCopyResult } from '@/tools/filesystem/create/dd/copy/result.js';
import type { Input as DdInput } from '@/tools/filesystem/create/dd/input.js';
import type { Paths as DdPaths } from '@/tools/filesystem/create/dd/paths.js';
import type { Run as DdRun } from '@/tools/filesystem/create/dd/run.js';
import type { RunState as DdRunState } from '@/tools/filesystem/create/dd/run-state.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Writer as OutputWriter } from '@/core/fs/output/writer.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import { ParseDdCount } from '@/tools/filesystem/create/dd/parse-dd-count.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeOutputWriterFactory } from '@/core/fs/output/safe-output-writer-factory.js';

const DEFAULT_BLOCK_SIZE = 512;

/** Copies dd source data according to block budgets and seeks. */
export class DdBlocks {
  private readonly boundaryResolver: ParentDirectoryBoundaryResolver = new ParentDirectoryBoundaryResolver();

  private readonly budgetCalculator: ParseDdCount = new ParseDdCount();

  private readonly data: CopyDdData = new CopyDdData();

  private readonly defaultBlockSize: number = DEFAULT_BLOCK_SIZE;

  private readonly factory: SafeOutputWriterFactory = new SafeOutputWriterFactory();

  private readonly minimumSeekBytes: number = CollectionSizes.empty;

  private readonly signalChecker: AbortSignalChecking = new FsAbortSignalChecker();

  /** Copies dd input blocks and writes or streams the result. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<DdInput>,
    io: Ro<IO>,
  ): Promise<DdRun> {
    const paths: DdPaths = await this.resolvePaths(ctx, input);

    const state: DdRunState = await this.copyInput(
      ctx,
      input,
      io,
      paths.inputPath,
    );
    if (typeof paths.outputPath === 'undefined') {
      return this.finishStream(state);
    }
    return await this.finishFile(
      ctx,
      paths.outputPath,
      state,
    );
  }

  private async copyInput(
    ctx: Ro<RunContext>,
    input: Ro<DdInput>,
    io: Ro<IO>,
    inputPath: string | undefined,
  ): Promise<DdRunState> {
    const block: number = input.blockSize ?? this.defaultBlockSize;

    const budget: DdCopyBudget = this.budgetCalculator.budget(input, block);

    const source: AsyncIterable<Buffer> = this.sourceFor(
      ctx,
      inputPath,
      io,
      block,
    );

    const copied: DdCopyResult = await this.data.copy(
      source,
      budget,
      ctx.signal,
    );
    return {
      block,
      budget,
      copied,
    };
  }

  private async finishFile(
    ctx: Ro<RunContext>,
    outputPath: string,
    state: Ro<DdRunState>,
  ): Promise<DdRun> {
    const chunks: Buffer[] = [...state.copied.chunks];
    await this.writeOutput(
      ctx,
      outputPath,
      chunks,
      state.budget.seekBytes,
    );
    return {
      block: state.block,
      budget: state.budget,
      chunks,
      copied: state.copied.copied,
      outputPath,
    };
  }

  private finishStream(state: Ro<DdRunState>): DdRun {
    const chunks: Buffer[] = [...state.copied.chunks];
    if (state.budget.seekBytes > this.minimumSeekBytes) {
      chunks.unshift(Buffer.alloc(state.budget.seekBytes));
    }
    return {
      block: state.block,
      budget: state.budget,
      chunks,
      copied: state.copied.copied,
    };
  }

  private async resolveFollowed(ctx: Ro<RunContext>, requested: string): Promise<string> {
    const target = await ctx.sandbox.resolveFollow(requested);
    await ctx.permission.assert([{
      boundary: this.boundaryResolver.resolve(target.full),
      target,
    }]);
    return target.full;
  }

  private async resolveOutput(ctx: Ro<RunContext>, requested: string): Promise<string> {
    const writer: OutputWriter = this.factory.create(ctx.runtime);

    const target = await writer.resolve(ctx.sandbox, requested);
    await ctx.permission.assert([{
      boundary: writer.boundary(target.full),
      target,
    }]);
    return target.full;
  }

  private async resolvePaths(ctx: Ro<RunContext>, input: Ro<DdInput>): Promise<DdPaths> {
    const inputPath: string | undefined = typeof input.input === 'undefined'
      ? NO_VALUE
      : await this.resolveFollowed(ctx, input.input);

    const outputPath: string | undefined = typeof input.output === 'undefined'
      ? NO_VALUE
      : await this.resolveOutput(ctx, input.output);
    return {
      ...typeof inputPath === 'undefined' ? {} : { inputPath },
      ...typeof outputPath === 'undefined' ? {} : { outputPath },
    };
  }

  private sourceFor(
    ctx: Ro<RunContext>,
    inputPath: string | undefined,
    io: Ro<IO>,
    block: number,
  ): AsyncIterable<Buffer> {
    if (typeof inputPath === 'undefined') {
      if (typeof io.stdin === 'undefined') {
        throw new FsError('no input file and no stdin.', 'invalid');
      }
      return io.stdin;
    }
    return this.data.fileChunks(
      ctx,
      inputPath,
      block,
    );
  }

  private async writeOutput(
    ctx: Ro<RunContext>,
    outputPath: string,
    chunks: readonly Buf[],
    seekBytes: number,
  ): Promise<void> {
    this.signalChecker.check(ctx.signal);
    const writer: OutputWriter = this.factory.create(ctx.runtime);

    const data: Buffer = Buffer.concat(chunks);

    const payload: Buffer = data.length > CollectionSizes.empty
      ? Buffer.concat([Buffer.alloc(seekBytes), data])
      : data;
    await writer.write(
      outputPath,
      payload,
      { signal: ctx.signal },
    );
  }
}
