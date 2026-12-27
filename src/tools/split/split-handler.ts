import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { ChunkPlanner } from './chunk-planner.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SplitChunkPlanner } from './split-chunk.js';
import type { SplitChunkWriter } from './split-chunk-writer.js';
import type { SplitInput } from './split-input.js';
import type { SplitOptions } from './split-options.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { TWO } from '@/core/support/numbers/two.js';
import { WriteSplitChunks } from './write-split-chunks.js';

const DEFAULT_PREFIX = 'x';

/** Executes split requests by chunking input and writing output files. */
export class SplitHandler implements ToolHandler<SplitInput> {
  private readonly boundaryResolver: ParentDirectoryBoundaryResolver = new ParentDirectoryBoundaryResolver();

  private readonly planner: ChunkPlanner = new SplitChunkPlanner();

  private readonly reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly writer: SplitChunkWriter = new WriteSplitChunks();

  private static assertSplitInput(input: Ro<SplitInput>): void {
    const hasLines: boolean = typeof input.lines !== 'undefined';
    const hasBytes: boolean = typeof input.bytes !== 'undefined';
    if (hasLines === hasBytes) {
      throw new FsError('exactly one of lines or bytes is required.', 'invalid');
    }
  }

  private static optionsFor(input: Ro<SplitInput>): SplitOptions {
    return {
      additional: input.additionalSuffix ?? '',
      numeric: input.numeric ?? false,
      prefix: input.prefix ?? DEFAULT_PREFIX,
      suffixLength: input.suffixLength ?? TWO,
    };
  }

  /** Executes one split request and reports written chunks. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<SplitInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    SplitHandler.assertSplitInput(input);
    const options: SplitOptions = SplitHandler.optionsFor(input);
    const inputPath: string | undefined = await this.resolveInput(ctx, input);
    const paths: readonly string[] = typeof inputPath === 'undefined' ? [] : [inputPath];
    const data: Buffer = await this.reader.collect(this.reader.inputStream(paths, io.stdin));
    const chunks: Buffer[] = await this.splitChunks(data, input);
    this.planner.validateCapacity(
      chunks.length,
      options.suffixLength,
      options.numeric,
    );
    const names: string[] = this.planner.names(chunks.length, options);
    await this.writer.write(
      ctx,
      chunks,
      names,
    );
    return this.results.text('', {
      chunks: chunks.length,
      files: names,
    });
  }

  private async resolveInput(ctx: Ro<RunContext>, input: Ro<SplitInput>): Promise<string | undefined> {
    const requested: string | undefined = input.input;
    if (typeof requested === 'undefined') {
      return NO_VALUE;
    }
    const target = await ctx.sandbox.resolveFollow(requested);
    const entry: PermissionEntry = {
      boundary: this.boundaryResolver.resolve(target.full),
      target,
    };
    await ctx.permission.assert([entry]);
    return target.full;
  }

  private async splitChunks(data: Buf, input: Ro<SplitInput>): Promise<Buffer[]> {
    if (typeof input.lines === 'undefined') {
      return this.planner.bytes(data, Number(input.bytes));
    }
    return await this.planner.lines(data, input.lines);
  }
}
