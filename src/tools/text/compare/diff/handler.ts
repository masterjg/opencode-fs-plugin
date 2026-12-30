import type { Buf } from '@/core/readonly/buf.js';
import { ComputeTextDiff } from '@/tools/text/compare/diff/compute-text-diff.js';
import { DiffContext } from '@/tools/text/compare/diff/diff-context.js';
import { Directory as DiffDirectory } from '@/tools/text/compare/diff/directory/directory.js';
import { Entry as DiffDirectoryEntry } from '@/tools/text/compare/diff/directory/entry.js';
import type { Input as DiffInput } from '@/tools/text/compare/diff/input.js';
import type { Targets as DiffTargets } from '@/tools/text/compare/diff/targets.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { FormatDiff } from '@/tools/text/compare/diff/format-diff.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

interface FileDiffRequest {
  readonly ctx: Ro<RunContext>;
  readonly input: Ro<DiffInput>;
  readonly targets: Ro<DiffTargets>;
}

/**
 * Executes diff requests over files and directories.
 */
export class Handler implements ToolHandler<DiffInput> {
  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly differ: ComputeTextDiff = new ComputeTextDiff();

  private readonly directory: DiffDirectory;

  private readonly formatter: FormatDiff = new FormatDiff();

  public constructor() {
    this.directory = new DiffDirectory(
      new DiffDirectoryEntry(),
      this.formatter,
      this.differ,
    );
  }

  /**
   * Executes one diff request and returns equal or differing output.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
  ): Promise<ToolResult> {
    const targets: DiffTargets = await this.resolveOperands(ctx, input);
    if (targets.leftStats.isDirectory() || targets.rightStats.isDirectory()) {
      return await this.directory.compare(
        ctx,
        input,
        targets,
      );
    }
    return await this.compareFiles({
      ctx,
      input,
      targets,
    });
  }

  /**
   * Compares the content.
   *
   * @param input The input argument.
   * @param leftData The left data input.
   * @param rightData The right data input.
   * @returns The resulting value.
   */
  private compareContent(
    input: Ro<DiffInput>,
    leftData: Buf,
    rightData: Buf,
  ): ToolResult {
    if (this.differ.looksBinary(leftData, rightData)) {
      return this.formatter.result(false, `Binary files ${input.left} and ${input.right} differ\n`);
    }
    if (input.brief ?? false) {
      return this.formatter.result(false, `Files ${input.left} and ${input.right} differ\n`);
    }
    const oldText: string = leftData.toString('utf8');
    const newText: string = rightData.toString('utf8');
    if (this.differ.normalize(oldText, input) === this.differ.normalize(newText, input)) {
      return this.formatter.result(true);
    }
    return this.formatter.result(
      false,
      this.differ.patch({
        input,
        left: input.left,
        newText,
        oldText,
        right: input.right,
        unified: input.unified ?? DiffContext.unifiedLines,
      }),
    );
  }

  /**
   * Compares the files.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  private async compareFiles(request: Ro<FileDiffRequest>): Promise<ToolResult> {
    const {
      ctx,
      input,
      targets,
    } = request;
    const [leftData, rightData]: [Buffer, Buffer] = await this.calls.run(
      async (): Promise<[Buffer, Buffer]> => [
        await ctx.runtime.fs.readFile(targets.left.full),
        await ctx.runtime.fs.readFile(targets.right.full),
      ],
    );
    if (leftData.equals(rightData)) {
      return this.formatter.result(true);
    }
    return this.compareContent(
      input,
      leftData,
      rightData,
    );
  }

  /**
   * Resolves the operands.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async resolveOperands(ctx: Ro<RunContext>, input: Ro<DiffInput>): Promise<DiffTargets> {
    const left = await ctx.sandbox.resolveFollow(input.left);
    const right = await ctx.sandbox.resolveFollow(input.right);
    const leftStats = await ctx.sandbox.lstat(left.full, input.left);
    const rightStats = await ctx.sandbox.lstat(right.full, input.right);
    const entries: PermissionEntry[] = [
      {
        boundary: ctx.sandbox.boundaryFor(left.full, this.formatter.boundaryKind(leftStats)),
        target: left,
      },
      {
        boundary: ctx.sandbox.boundaryFor(right.full, this.formatter.boundaryKind(rightStats)),
        target: right,
      },
    ];
    await ctx.permission.assert(entries);
    return {
      left,
      leftStats,
      right,
      rightStats,
    };
  }
}
