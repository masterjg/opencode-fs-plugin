import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { Filter as FindmntFilter } from '@/tools/search/findmnt/filter.js';
import type { Input as FindmntInput } from '@/tools/search/findmnt/input.js';
import { TableFormatter as FindmntTableFormatter } from '@/tools/search/findmnt/table-formatter.js';
import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import { LineParser as MountInfoLineParser } from '@/core/fs/mountinfo/line-parser.js';
import { ProcMountInfoReader } from '@/core/fs/mountinfo/proc-mount-info-reader.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Executes findmnt requests by reading, filtering, and formatting mounts.
 */
export class Handler implements ToolHandler<FindmntInput> {
  private readonly formatter: FindmntTableFormatter = new FindmntTableFormatter();

  private readonly parser: MountInfoLineParser = new MountInfoLineParser();

  private readonly reader: ProcMountInfoReader = new ProcMountInfoReader();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly rowsFilter: FindmntFilter = new FindmntFilter();

  /**
   * Resolves requested path filters against the sandbox.
   *
   * @param ctx The ctx input.
   * @param paths The paths input.
   * @returns The resulting value.
   */
  private static async filterPaths(ctx: Ro<RunContext>, paths: readonly string[] | undefined): Promise<string[]> {
    if (typeof paths === 'undefined' || paths.length === CollectionSizes.empty) {
      return [];
    }
    return await ctx.tasks.map({
      items: paths,

      /**
       * Resolves one path filter.
       *
       * @param requested The requested input.
       * @returns The resulting value.
       */
      mapper: async (requested: string): Promise<string> => {
        const resolved: ResolvedTarget = await ctx.sandbox.resolveForWrite(requested);
        return resolved.full;
      },
      signal: ctx.signal,
    });
  }

  /**
   * Executes one findmnt request and returns newline-terminated rows.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<FindmntInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted(['*']);
    const text: string = await this.reader.read(ctx.runtime);
    const paths: string[] = await Handler.filterPaths(ctx, input.paths);
    const filterInput: Ro<FindmntInput> = paths.length === CollectionSizes.empty ? input : { ...input, paths };
    const rows: MountInfo[] = this.rowsFilter.filter(this.rowsOf(text), filterInput);
    const lines: string[] = this.lines(rows, input.noHeader ?? false);
    const output: string = lines.length > CollectionSizes.empty ? `${lines.join('\n')}\n` : '';
    return this.results.text(
      output,
      { mounts: rows.length },
      ExitCodes.success,
    );
  }

  /**
   * Adds the header line unless suppressed.
   *
   * @param rows The rows input.
   * @param noHeader The no header input.
   * @returns The resulting value.
   */
  private lines(rows: readonly MountInfo[], noHeader: boolean): string[] {
    const formatted: string[] = rows.map((row: Ro<MountInfo>): string => this.formatter.format(row));
    return noHeader ? formatted : [this.formatter.header(), ...formatted];
  }

  /**
   * Parses non-empty mountinfo lines into rows.
   *
   * @param text The text input.
   * @returns The resulting value.
   */
  private rowsOf(text: string): MountInfo[] {
    return text.split('\n')
      .filter((line: string): boolean => line.length > CollectionSizes.empty)
      .map((line: string): MountInfo => this.parser.parse(line));
  }
}
