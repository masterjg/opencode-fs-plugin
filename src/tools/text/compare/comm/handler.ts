import { BlockResultBuilder } from '@/core/text/block-result-builder.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Input as CommInput } from '@/tools/text/compare/comm/input.js';
import type { Rows as CommRows } from '@/tools/text/compare/comm/rows.js';
import { CompareCommLines } from '@/tools/text/compare/comm/compare-comm-lines.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

/**
 * Executes comm requests by reading and merging sorted files.
 */
export class Handler implements ToolHandler<CommInput> {
  private readonly calls: FsCallRunner;

  private readonly merger: CompareCommLines = new CompareCommLines();

  private readonly results: BufferResultFactory;

  private readonly textUtilities: UnicodeTextUtilities;

  /**
   * Creates a handler backed by error, result, and text services.
   */
  public constructor() {
    this.calls = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());
    this.results = new BufferResultFactory();
    this.textUtilities = new UnicodeTextUtilities(new NamedRegexGroups());
  }

  /**
   * Resolves the followed.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  private static async resolveFollowed(ctx: Ro<RunContext>, requested: string): Promise<string> {
    const target = await ctx.sandbox.resolveFollow(requested);
    const entry: PermissionEntry = {
      boundary: target.full,
      target,
    };
    await ctx.permission.assert([entry]);
    return target.full;
  }

  /**
   * Executes one comm request and returns column-aligned lines.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<CommInput>,
  ): Promise<ToolResult> {
    const rows: CommRows = await this.readRows(
      ctx,
      input.left,
      input.right,
    );
    const output: string[] = this.merger.merge(rows, input);
    const builder: FactoryResultBuilder = new BlockResultBuilder(this.results);
    return builder.build(output, { lines: output.length });
  }

  /**
   * Reads the file.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @returns The resulting value.
   */
  private async readFile(ctx: Ro<RunContext>, full: string): Promise<string> {
    return await this.calls.run<string>(
      async (): Promise<string> => await ctx.runtime.fs.readFile(full, 'utf8'),
    );
  }

  /**
   * Reads the rows.
   *
   * @param ctx The ctx input.
   * @param left The left input.
   * @param right The right input.
   * @returns The resulting value.
   */
  private async readRows(ctx: Ro<RunContext>, left: string, right: string): Promise<CommRows> {
    const leftFull: string = await Handler.resolveFollowed(ctx, left);
    const rightFull: string = await Handler.resolveFollowed(ctx, right);
    const [leftText, rightText]: [string, string] = await Promise.all([
      this.readFile(ctx, leftFull),
      this.readFile(ctx, rightFull),
    ]);
    return {
      left: this.textUtilities.splitLines(leftText),
      right: this.textUtilities.splitLines(rightText),
    };
  }
}
