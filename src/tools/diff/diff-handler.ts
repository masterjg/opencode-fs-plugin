import type { Buf } from '@/core/support/readonly/buf.js';
import { ComputeTextDiff } from './compute-text-diff.js';
import { DiffDirectory } from './diff-directory.js';
import { DiffDirectoryEntry } from './diff-directory-entry.js';
import type { DiffFormatter } from './diff-formatter.js';
import type { DiffInput } from './diff-input.js';
import type { DiffTargets } from './diff-targets.js';
import type { DirectoryDiffer } from './directory-differ.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import { FormatDiff } from './format-diff.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TextDiffer } from './text-differ.js';
import { THREE } from '@/core/support/numbers/three.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

interface FileDiffRequest {
  readonly ctx: Ro<RunContext>;
  readonly input: Ro<DiffInput>;
  readonly targets: Ro<DiffTargets>;
}

/** Executes diff requests over files and directories. */
export class DiffHandler implements ToolHandler<DiffInput> {
  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly differ: TextDiffer = new ComputeTextDiff();

  private readonly directory: DirectoryDiffer;

  private readonly formatter: DiffFormatter = new FormatDiff();

  public constructor() {
    this.directory = new DiffDirectory(
      new DiffDirectoryEntry(),
      this.formatter,
      this.differ,
    );
  }

  /** Executes one diff request and returns equal or differing output. */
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
    const oldText: string = this.differ.normalize(leftData.toString('utf8'), input);
    const newText: string = this.differ.normalize(rightData.toString('utf8'), input);
    if (oldText === newText) {
      return this.formatter.result(true);
    }
    return this.formatter.result(
      false,
      this.differ.patch(
        input.left,
        input.right,
        oldText,
        newText,
        input.unified ?? THREE,
      ),
    );
  }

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
