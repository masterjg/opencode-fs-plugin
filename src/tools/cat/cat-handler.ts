import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { AnyTrueFlagChecker } from '@/tools/shared/text/any-true-flag-checker.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CatInput } from './cat-input.js';
import { CatLineFormatter } from './cat-line-formatter.js';
import type { CatLineFormatting } from './cat-line-formatting.js';
import { CatLineNumberer } from './cat-line-numberer.js';
import type { CatLineNumbering } from './cat-line-numbering.js';
import { CatLineRenderer } from './cat-line-renderer.js';
import type { CatLineRendering } from './cat-line-rendering.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { FlagChecker } from '@/tools/shared/text/flag-checker.js';
import type { InputAliasResolver } from '@/core/input/input-alias-resolver.js';
import type { IO } from '@/core/contracts/io.js';
import { JoinedResultBuilder } from '@/tools/shared/text/joined-result-builder.js';
import type { OpenedTextInput } from '@/tools/shared/text/opened-text-input.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/permission-checking-read-target-resolver.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/sandbox-text-input-opener.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputOpener } from '@/tools/shared/text/text-input-opener.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const FORMAT_FLAGS: readonly (keyof CatInput)[] = [
  'number',
  'numberNonBlank',
  'showEnds',
  'showNonPrinting',
  'showTabs',
  'squeezeBlank',
];

/** Executes cat calls over files or stdin with optional line decorations. */
export class CatHandler implements ToolHandler<CatInput> {
  private readonly aliases: InputAliasResolver = new AliasInputResolver();

  private readonly checker: FlagChecker = new AnyTrueFlagChecker();

  private readonly formatter: CatLineFormatting = new CatLineFormatter();

  private readonly joiner: TextResultBuilder = new JoinedResultBuilder(new BufferResultFactory());

  private readonly numberer: CatLineNumbering = new CatLineNumberer();

  private readonly opener: TextInputOpener;

  private readonly reader: StreamReader;

  private readonly renderer: CatLineRendering;

  private readonly results: ResultFactory = new BufferResultFactory();

  public constructor() {
    const reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.reader = reader;
    this.opener = new SandboxTextInputOpener(
      new PermissionCheckingReadTargetResolver(),
      reader,
    );
    this.renderer = new CatLineRenderer(this.formatter, this.numberer);
  }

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
