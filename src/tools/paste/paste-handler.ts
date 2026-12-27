import { BlockResultBuilder } from '@/tools/shared/text/block-result.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { JoinPasteLines } from './join-paste-lines.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import type { PasteInput } from './paste-input.js';
import type { PasteJoiner } from './paste-joiner.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DEFAULT_DELIMITER = '\t';

/** Executes paste requests by reading tables and joining their rows. */
export class PasteHandler implements ToolHandler<PasteInput> {
  private readonly delimiter: string = DEFAULT_DELIMITER;

  private readonly joiner: PasteJoiner = new JoinPasteLines();

  private readonly reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly resolver: PermissionCheckingReadTargetResolver = new PermissionCheckingReadTargetResolver();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly textUtilities: TextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  private readonly zero: number = ZERO;

  /** Executes one paste request and returns joined rows. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<PasteInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const targets: InputTarget[] = await this.resolver.resolve(ctx, input.paths ?? []);
    const tables: string[][] = await this.readTables(
      ctx,
      targets,
      io,
    );
    const delimiters: string = typeof input.delimiters === 'undefined' || input.delimiters.length === this.zero
      ? this.delimiter
      : input.delimiters;
    const rows: string[] = this.joiner.buildRows(
      tables,
      delimiters,
      input.serial ?? false,
    );
    const builder: TextResultBuilder = new BlockResultBuilder(this.results);
    return builder.build(rows, { rows: rows.length });
  }

  private async readTables(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    io: Ro<IO>,
  ): Promise<string[][]> {
    if (targets.length === this.zero) {
      const data: Buf = await this.reader.collect(this.reader.inputStream([], io.stdin));
      return [this.textUtilities.splitLines(data.toString('utf8'))];
    }
    return await ctx.tasks.map({
      items: targets,
      mapper: async (target: InputTarget): Promise<string[]> => {
        const data: Buf = await this.reader.collect(this.reader.readFiles([target.full]));
        return this.textUtilities.splitLines(data.toString('utf8'));
      },
      signal: ctx.signal,
    });
  }
}
