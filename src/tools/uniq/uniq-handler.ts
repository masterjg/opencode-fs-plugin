import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { DedupeUniqLines } from './dedupe-uniq-lines.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { IO } from '@/core/contracts/io.js';
import { LineStreamTextInputReader } from '@/tools/shared/text/line-stream-text-input-reader.js';
import type { LineTextInput } from '@/tools/shared/text/line-text-input.js';
import { NewlineResultBuilder } from '@/tools/shared/text/newline-result-builder.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/permission-checking-read-target-resolver.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/sandbox-text-input-opener.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputOpener } from '@/tools/shared/text/text-input-opener.js';
import type { TextLineInputReader } from '@/tools/shared/text/text-line-input-reader.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { UniqDeduper } from './uniq-deduper.js';
import type { UniqInput } from './uniq-input.js';

/** Executes uniq requests over decoded line inputs. */
export class UniqHandler implements ToolHandler<UniqInput> {
  private readonly builder: TextResultBuilder;

  private readonly deduper: UniqDeduper = new DedupeUniqLines();

  private readonly inputReader: TextLineInputReader;

  private readonly opener: TextInputOpener;

  private readonly reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly results: ResultFactory = new BufferResultFactory();

  public constructor() {
    this.opener = new SandboxTextInputOpener(new PermissionCheckingReadTargetResolver(), this.reader);
    this.inputReader = new LineStreamTextInputReader(this.opener, this.reader);
    this.builder = new NewlineResultBuilder(this.results);
  }

  /** Executes an uniq request and builds newline-terminated output. */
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
