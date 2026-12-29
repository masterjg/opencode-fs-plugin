import type { Buf } from '@/core/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import { NO_VALUE } from '@/core/no-value.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ChunkPlanner as SplitChunkPlanner } from '@/tools/text/transform/split/chunk-planner.js';
import type { Input as SplitInput } from '@/tools/text/transform/split/input.js';
import type { Options as SplitOptions } from '@/tools/text/transform/split/options.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { WriteSplitChunks } from '@/tools/text/transform/split/write-split-chunks.js';

const DEFAULT_PREFIX = 'x';

const DEFAULT_SUFFIX_LENGTH = 2;

/** Executes split requests by chunking input and writing output files. */
export class Handler extends TextToolHandler<SplitInput> implements ToolHandler<SplitInput> {
  private readonly boundaryResolver: ParentDirectoryBoundaryResolver = new ParentDirectoryBoundaryResolver();

  private readonly planner: SplitChunkPlanner = new SplitChunkPlanner();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly writer: WriteSplitChunks = new WriteSplitChunks();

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
      suffixLength: input.suffixLength ?? DEFAULT_SUFFIX_LENGTH,
    };
  }

  /** Executes one split request and reports written chunks. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<SplitInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    Handler.assertSplitInput(input);
    const options: SplitOptions = Handler.optionsFor(input);

    const inputPath: string | undefined = await this.resolveInput(ctx, input);

    const paths: readonly string[] = typeof inputPath === 'undefined' ? [] : [inputPath];

    const data: Buffer = await this.inputs.stream.collect(
      this.inputs.stream.inputStream(paths, io.stdin),
    );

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

    const entry: PermissionEntry = { boundary: this.boundaryResolver.resolve(target.full), target };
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
