import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { AnyTrueFlagChecker } from '@/core/text/any-true-flag-checker.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Input as CatInput } from '@/tools/text/read/cat/input.js';
import { Formatter as CatLineFormatter } from '@/tools/text/read/cat/line/formatter.js';
import { Numberer as CatLineNumberer } from '@/tools/text/read/cat/line/numberer.js';
import { Renderer as CatLineRenderer } from '@/tools/text/read/cat/line/renderer.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { IO } from '@/core/contracts/io.js';
import { JoinedResultBuilder } from '@/core/text/joined-result-builder.js';
import type { OpenedTextInput } from '@/core/text/opened-text-input.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/core/text/sandbox-text-input-opener.js';
import type { Opener as TextInputOpener } from '@/core/text/input/opener.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const FORMAT_FLAGS: readonly (keyof CatInput)[] = [
  'number',
  'numberNonBlank',
  'showEnds',
  'showNonPrinting',
  'showTabs',
  'squeezeBlank',
];

/**
 * Executes cat calls over files or stdin with optional line decorations.
 */
export class Handler implements ToolHandler<CatInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly checker: AnyTrueFlagChecker = new AnyTrueFlagChecker();

  private readonly formatter: CatLineFormatter = new CatLineFormatter();

  private readonly joiner: FactoryResultBuilder = new JoinedResultBuilder(new BufferResultFactory());

  private readonly numberer: CatLineNumberer = new CatLineNumberer();

  private readonly opener: TextInputOpener;

  private readonly reader: BufferedStreamReader;

  private readonly renderer: CatLineRenderer;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  public constructor() {
    const reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.reader = reader;
    this.opener = new SandboxTextInputOpener(
      new PermissionCheckingReadTargetResolver(),
      reader,
    );
    this.renderer = new CatLineRenderer(this.formatter, this.numberer);
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<CatInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: readonly string[] = this.aliases.pathsFrom(input) ?? [];
    const opened: OpenedTextInput = await this.opener.open(
      ctx,
      paths,
      io.stdin,
    );
    if (!this.checker.anyTrue(input, FORMAT_FLAGS)) {
      const data: Buffer = await this.reader.collect(opened.stream);
      return this.results.binary(data, { paths });
    }
    const rows: string[] = await this.renderer.render(
      this.reader.lines(opened.stream),
      input,
    );
    return this.joiner.build(rows, { paths });
  }
}
