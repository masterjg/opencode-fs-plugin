import { AnyTrueFlagChecker } from '@/core/text/any-true-flag-checker.js';
import { BlockResultBuilder } from '@/core/text/block-result-builder.js';
import type { Buf } from '@/core/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/core/text/collected-text-input.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { CountWc } from '@/tools/text/read/wc/count-wc.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TextColumnWidths } from '@/tools/text/shared/text-column-widths.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Counts as WcCounts } from '@/tools/text/read/wc/counts.js';
import type { Input as WcInput } from '@/tools/text/read/wc/input.js';
import type { NamedCounts as WcNamedCounts } from '@/tools/text/read/wc/named-counts.js';

const COUNT_FLAGS: readonly (keyof WcInput)[] = [
  'bytes',
  'chars',
  'lines',
  'maxLineLength',
  'words',
];

/** Executes wc requests by measuring inputs and formatting count rows. */
export class Handler extends TextToolHandler<WcInput> implements ToolHandler<WcInput> {
  private readonly checker: AnyTrueFlagChecker = new AnyTrueFlagChecker();

  private readonly computer: CountWc = new CountWc();

  private readonly countColumnWidth: number = TextColumnWidths.countColumn;

  private readonly emptyCount: number = CollectionSizes.empty;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private static columns(
    counts: Ro<WcCounts>,
    input: Ro<WcInput>,
    defaults: boolean,
  ): [boolean, number][] {
    return [
      [Handler.enabled(defaults, input.lines), counts.lines],
      [Handler.enabled(defaults, input.words), counts.words],
      [Handler.enabled(defaults, input.bytes), counts.bytes],
      [input.chars ?? false, counts.chars],
      [input.maxLineLength ?? false, counts.maxLine],
    ];
  }

  private static enabled(defaults: boolean, flag: boolean | undefined): boolean {
    return defaults || (flag ?? false);
  }

  /** Executes one wc call and returns formatted count rows. */
  public readonly execute: ToolHandler<WcInput>['execute'] = async (
    ctx,
    input,
    io,
  ): Promise<ToolResult> => {
    const targets: InputTarget[] = await this.inputs.resolver.resolve(ctx, input.paths ?? []);

    const measured: WcNamedCounts[] = await this.measure(
      ctx,
      targets,
      io,
    );

    const total: WcCounts = this.sum(measured);
    if (measured.length > CollectionSizes.single) {
      measured.push({
        counts: total,
        name: 'total',
      });
    }
    const defaults: boolean = !this.checker.anyTrue(input, COUNT_FLAGS);

    const rows: string[] = measured.map(
      (result: Ro<WcNamedCounts>): string => this.format(
        result,
        input,
        defaults,
      ),
    );

    const builder: FactoryResultBuilder = new BlockResultBuilder(this.results);
    return builder.build(rows, { total });
  };

  private format(
    result: Ro<WcNamedCounts>,
    input: Ro<WcInput>,
    defaults: boolean,
  ): string {
    const values: number[] = [];
    for (const [enabled, value] of Handler.columns(
      result.counts,
      input,
      defaults,
    )) {
      if (enabled) {
        values.push(value);
      }
    }
    const joined: string = values
      .map((value: number): string => String(value).padStart(this.countColumnWidth))
      .join(' ');
    return `${joined}${result.name === '' ? '' : ` ${result.name}`}`;
  }

  private async measure(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    io: Ro<IO>,
  ): Promise<WcNamedCounts[]> {
    if (targets.length === CollectionSizes.empty) {
      const collected: CollectedTextInput = await this.inputs.collector.read(
        ctx,
        [],
        io.stdin,
      );
      return [{ counts: this.computer.count(collected.data), name: '' }];
    }
    const measured: WcNamedCounts[] = [];
    await ctx.tasks.eachSequential(targets, async (target: InputTarget): Promise<void> => {
      const data: Buf = await this.inputs.stream.collect(
        this.inputs.stream.readFiles([target.full]),
      );
      measured.push({
        counts: this.computer.count(data),
        name: target.requested,
      });
    });
    return measured;
  }

  private sum(results: Ro<WcNamedCounts[]>): WcCounts {
    return results.reduce(
      (total: Ro<WcCounts>, result: Ro<WcNamedCounts>): WcCounts => ({
        bytes: total.bytes + result.counts.bytes,
        chars: total.chars + result.counts.chars,
        lines: total.lines + result.counts.lines,
        maxLine: Math.max(total.maxLine, result.counts.maxLine),
        words: total.words + result.counts.words,
      }),
      {
        bytes: this.emptyCount,
        chars: this.emptyCount,
        lines: this.emptyCount,
        maxLine: this.emptyCount,
        words: this.emptyCount,
      },
    );
  }
}
