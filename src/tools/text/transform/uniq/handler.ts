import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { DedupeUniqLines } from '@/tools/text/transform/uniq/dedupe-uniq-lines.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { IO } from '@/core/contracts/io.js';
import { StreamTextInputReader as LineStreamTextInputReader } from '@/core/text/line/stream-text-input-reader.js';
import type { TextInput as LineTextInput } from '@/core/text/line/text-input.js';
import { NewlineResultBuilder } from '@/core/text/newline-result-builder.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/core/text/sandbox-text-input-opener.js';
import type { Opener as TextInputOpener } from '@/core/text/input/opener.js';
import type { InputReader as TextLineInputReader } from '@/core/text/line/input-reader.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Input as UniqInput } from '@/tools/text/transform/uniq/input.js';

/**
 * Executes uniq requests over decoded line inputs.
 */
export class Handler implements ToolHandler<UniqInput> {
  private readonly builder: FactoryResultBuilder;

  private readonly deduper: DedupeUniqLines = new DedupeUniqLines();

  private readonly inputReader: TextLineInputReader;

  private readonly opener: TextInputOpener;

  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor() {
    this.opener = new SandboxTextInputOpener(new PermissionCheckingReadTargetResolver(), this.reader);
    this.inputReader = new LineStreamTextInputReader(this.opener, this.reader);
    this.builder = new NewlineResultBuilder(this.results);
  }

  /**
   * Executes an uniq request and builds newline-terminated output.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<UniqInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const opened: LineTextInput = await this.inputReader.readLines(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const rows: string[] = await this.deduper.dedupe(input, opened.stream);
    return this.builder.build(rows);
  }
}
