import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FormatHash } from './format-hash.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { HashAlgorithm } from './hash-algorithm.js';
import { HashFile } from './hash-file.js';
import type { HashInput } from './hash-input.js';
import { HashStream } from './hash-stream.js';
import type { InputAliasResolving } from '@/core/input/input-alias-resolving.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/permission-checking-read-target-resolver.js';
import type { ReadTargetResolver } from '@/core/sandbox/read-target-resolver.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { ToolExitCode } from '@/core/contracts/tool-exit-code.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes hash requests over files or stdin with bounded parallelism. */
export class HashHandler implements ToolHandler<HashInput> {
  private readonly aliases: InputAliasResolving = new AliasInputResolver();

  private readonly fileHasher: HashFile;

  private readonly formatter: FormatHash = new FormatHash();

  private readonly reader: StreamReader;

  private readonly resolver: ReadTargetResolver = new PermissionCheckingReadTargetResolver();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly streamHasher: HashStream = new HashStream();

  private readonly zero: ToolExitCode = ZERO;

  /** Wires shared streaming, digest, and formatting services. */
  public constructor() {
    this.reader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.fileHasher = new HashFile(this.reader, this.streamHasher);
  }

  /** Executes one hash call and returns checksum lines. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<HashInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const algorithm: HashAlgorithm = input.algorithm ?? 'sha256';
    const files: readonly string[] | undefined = this.aliases.filesFrom(input);
    if (typeof files === 'undefined' || files.length === this.zero) {
      return await this.hashStdin(io, algorithm);
    }
    return await this.hashFiles(
      ctx,
      input,
      algorithm,
      files,
    );
  }

  /** Hashes one target and formats its checksum line. */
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

  /** Resolves and hashes every requested file in parallel order. */
  private async hashFiles(
    ctx: Ro<RunContext>,
    input: Ro<HashInput>,
    algorithm: HashAlgorithm,
    files: readonly string[],
  ): Promise<ToolResult> {
    const targets: InputTarget[] = await this.resolver.resolve(ctx, files);
    const tag: boolean = input.tag ?? false;
    const lines: string[] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: InputTarget): Promise<string> => await this.checksumLine(
        algorithm,
        target,
        tag,
      ),
      signal: ctx.signal,
    });
    return this.results.text(
      `${lines.join('\n')}\n`,
      { algorithm, files },
      this.zero,
    );
  }

  /** Hashes a non-empty stdin stream or rejects a missing input source. */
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
      this.zero,
    );
  }
}
