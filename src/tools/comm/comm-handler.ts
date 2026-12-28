import { BlockResultBuilder } from '@/tools/shared/text/block-result-builder.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CommInput } from './comm-input.js';
import type { CommLineMerger } from './comm-line-merger.js';
import type { CommRows } from './comm-rows.js';
import { CompareCommLines } from './compare-comm-lines.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';

/** Executes comm requests by reading and merging sorted files. */
export class CommHandler implements ToolHandler<CommInput> {
  private readonly calls: FsCallRunner;

  private readonly merger: CommLineMerger = new CompareCommLines();

  private readonly results: ResultFactory;

  private readonly textUtilities: TextUtilities;

  /** Creates a handler backed by error, result, and text services. */
  public constructor() {
    this.calls = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());
    this.results = new BufferResultFactory();
    this.textUtilities = new UnicodeTextUtilities(new NamedRegexGroups());
  }

  private static async resolveFollowed(ctx: Ro<RunContext>, requested: string): Promise<string> {
    const target = await ctx.sandbox.resolveFollow(requested);
    const entry: PermissionEntry = {
      boundary: target.full,
      target,
    };
    await ctx.permission.assert([entry]);
    return target.full;
  }

  /** Executes one comm request and returns column-aligned lines. */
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
    const builder: TextResultBuilder = new BlockResultBuilder(this.results);
    return builder.build(output, { lines: output.length });
  }

  private async readFile(ctx: Ro<RunContext>, full: string): Promise<string> {
    return await this.calls.run<string>(
      async (): Promise<string> => await ctx.runtime.fs.readFile(full, 'utf8'),
    );
  }

  private async readRows(ctx: Ro<RunContext>, left: string, right: string): Promise<CommRows> {
    const leftFull: string = await CommHandler.resolveFollowed(ctx, left);
    const rightFull: string = await CommHandler.resolveFollowed(ctx, right);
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
