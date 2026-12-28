import { AnyTrueFlagChecker } from '@/tools/shared/text/any-true-flag-checker.js';
import { BlockResultBuilder } from '@/tools/shared/text/block-result-builder.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/tools/shared/text/collected-text-input.js';
import { CountWc } from './count-wc.js';
import type { FlagChecker } from '@/tools/shared/text/flag-checker.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SEVEN } from '@/core/support/numbers/seven.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import { TextToolHandler } from '@/tools/shared/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { WcCountComputer } from './wc-count-computer.js';
import type { WcCounts } from './wc-counts.js';
import type { WcInput } from './wc-input.js';
import type { WcNamedCounts } from './wc-named-counts.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const COUNT_FLAGS: readonly (keyof WcInput)[] = [
  'bytes',
  'chars',
  'lines',
  'maxLineLength',
  'words',
];

/** Executes wc requests by measuring inputs and formatting count rows. */
export class WcHandler extends TextToolHandler<WcInput> implements ToolHandler<WcInput> {
  private readonly checker: FlagChecker = new AnyTrueFlagChecker();

  private readonly computer: WcCountComputer = new CountWc();

  private readonly one: number = ONE;

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly seven: number = SEVEN;

  private readonly zero: number = ZERO;

  private static columns(
    counts: Ro<WcCounts>,
    input: Ro<WcInput>,
    defaults: boolean,
  ): [boolean, number][] {
    return [
      [WcHandler.enabled(defaults, input.lines), counts.lines],
      [WcHandler.enabled(defaults, input.words), counts.words],
      [WcHandler.enabled(defaults, input.bytes), counts.bytes],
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
    if (measured.length > this.one) {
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
    const builder: TextResultBuilder = new BlockResultBuilder(this.results);
    return builder.build(rows, { total });
  };

  private format(
    result: Ro<WcNamedCounts>,
    input: Ro<WcInput>,
    defaults: boolean,
  ): string {
    const values: number[] = [];
    for (const [enabled, value] of WcHandler.columns(
      result.counts,
      input,
      defaults,
    )) {
      if (enabled) {
        values.push(value);
      }
    }
    const joined: string = values
      .map((value: number): string => String(value).padStart(this.seven))
      .join(' ');
    return `${joined}${result.name === '' ? '' : ` ${result.name}`}`;
  }

  private async measure(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    io: Ro<IO>,
  ): Promise<WcNamedCounts[]> {
    if (targets.length === this.zero) {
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
        bytes: this.zero,
        chars: this.zero,
        lines: this.zero,
        maxLine: this.zero,
        words: this.zero,
      },
    );
  }
}
