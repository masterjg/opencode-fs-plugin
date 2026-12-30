import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { FormatHash } from '@/tools/filesystem/inspect/hash/format-hash.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Algorithm as HashAlgorithm } from '@/tools/filesystem/inspect/hash/algorithm.js';
import { File as HashFile } from '@/tools/filesystem/inspect/hash/file.js';
import type { Input as HashInput } from '@/tools/filesystem/inspect/hash/input.js';
import { Stream as HashStream } from '@/tools/filesystem/inspect/hash/stream.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import type {
  ParallelMapRequest,
} from '@/core/runtime/concurrency/parallel-map-request.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import type { ReadTargetResolver } from '@/core/sandbox/targets/read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Executes hash requests over files or stdin with bounded parallelism.
 */
export class Handler implements ToolHandler<HashInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly fileHasher: HashFile;

  private readonly formatter: FormatHash = new FormatHash();

  private readonly reader: BufferedStreamReader;

  private readonly resolver: ReadTargetResolver = new PermissionCheckingReadTargetResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly streamHasher: HashStream = new HashStream();

  /**
   * Wires shared streaming, digest, and formatting services.
   */
  public constructor() {
    this.reader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.fileHasher = new HashFile(this.reader, this.streamHasher);
  }

  /**
   * Executes one hash call and returns checksum lines.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<HashInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const algorithm: HashAlgorithm = input.algorithm ?? 'sha256';
    const files: readonly string[] | undefined = this.aliases.filesFrom(input);
    if (typeof files === 'undefined' || files.length === CollectionSizes.empty) {
      return await this.hashStdin(io, algorithm);
    }
    return await this.hashFiles(
      ctx,
      input,
      algorithm,
      files,
    );
  }

  /**
   * Hashes one target and formats its checksum line.
   *
   * @param algorithm The algorithm input.
   * @param target The target input.
   * @param tag The tag input.
   * @returns The resulting value.
   */
  private async checksumLine(
    algorithm: HashAlgorithm,
    target: Ro<InputTarget>,
    tag: boolean,
  ): Promise<string> {
    const digest: string = await this.fileHasher.digest(algorithm, target.full);
    return this.formatter.line(
      algorithm,
      target.requested,
      digest,
      tag,
    );
  }

  /**
   * Resolves and hashes every requested file in parallel order.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param algorithm The algorithm input.
   * @param files The files input.
   * @returns The resulting value.
   */
  private async hashFiles(
    ctx: Ro<RunContext>,
    input: Ro<HashInput>,
    algorithm: HashAlgorithm,
    files: readonly string[],
  ): Promise<ToolResult> {
    const targets: InputTarget[] = await this.resolver.resolve(ctx, files);
    const tag: boolean = input.tag ?? false;
    const request: ParallelMapRequest<InputTarget, string> = {
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: InputTarget): Promise<string> => await this.checksumLine(
        algorithm,
        target,
        tag,
      ),
      signal: ctx.signal,
    };
    const lines: string[] = await ctx.tasks.map(request);
    return this.results.text(
      `${lines.join('\n')}\n`,
      { algorithm, files },
      ExitCodes.success,
    );
  }

  /**
   * Hashes a non-empty stdin stream or rejects a missing input source.
   *
   * @param io The io input.
   * @param algorithm The algorithm input.
   * @returns The resulting value.
   */
  private async hashStdin(io: Ro<IO>, algorithm: HashAlgorithm): Promise<ToolResult> {
    if (typeof io.stdin === 'undefined') {
      throw new FsError('hash needs files: [...] or stdin.', 'invalid');
    }
    const digest: string = await this.streamHasher.digest(algorithm, io.stdin);
    return this.results.text(
      `${this.formatter.line(
        algorithm,
        '-',
        digest,
        false,
      )}\n`,
      { algorithm, stdin: true },
      ExitCodes.success,
    );
  }
}
