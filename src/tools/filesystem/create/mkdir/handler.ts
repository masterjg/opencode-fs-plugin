import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { DirectoryCreator as MkdirDirectoryCreator } from '@/tools/filesystem/create/mkdir/directory-creator.js';
import type { Input as MkdirInput } from '@/tools/filesystem/create/mkdir/input.js';
import type { Outcome as MkdirOutcome } from '@/tools/filesystem/create/mkdir/outcome.js';
import { PathResolver as MkdirPathResolver } from '@/tools/filesystem/create/mkdir/path-resolver.js';
import { NO_VALUE } from '@/core/no-value.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const BASE_MODE = 0o777;

/**
 * Handler implementing the `mkdir` tool.
 */
export class Handler implements ToolHandler<MkdirInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Parses the mode.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static parseMode(ctx: Ro<RunContext>, input: Ro<MkdirInput>): number | undefined {
    if (typeof input.mode === 'undefined') {
      return NO_VALUE;
    }
    return new PosixFileModeCodec(ctx.runtime).parse(
      input.mode,
      BASE_MODE,
      true,
    );
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<MkdirInput>): Promise<ToolResult> {
    const directories: readonly string[] = this.aliases.directoryPaths(input);
    const mode: number | undefined = Handler.parseMode(ctx, input);
    const creator: MkdirDirectoryCreator = new MkdirDirectoryCreator(ctx.runtime);
    const resolver: MkdirPathResolver = new MkdirPathResolver();
    const summaries: string[] = [];
    let createdAny: boolean = false;
    await ctx.tasks.eachSequential(directories, async (requested: string): Promise<void> => {
      const outcome: MkdirOutcome = await creator.create(
        requested,
        await resolver.resolve(ctx, requested),
        input,
        mode,
      );
      createdAny ||= outcome.created;
      if (outcome.summary.length > CollectionSizes.empty) {
        summaries.push(outcome.summary);
      }
    });
    return this.results.text(summaries.join(''), {
      created: createdAny,
      ...directories.length === CollectionSizes.single ? { path: directories[SequenceIndexes.first] } : {},
      mode: mode ?? null,
      paths: directories,
    });
  }
}
