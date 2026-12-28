import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { InputAliasResolving } from '@/core/input/input-alias-resolving.js';
import type { MkdirCreator } from './mkdir-creator.js';
import { MkdirDirectoryCreator } from './mkdir-directory-creator.js';
import type { MkdirInput } from './mkdir-input.js';
import type { MkdirOutcome } from './mkdir-outcome.js';
import { MkdirPathResolver } from './mkdir-path-resolver.js';
import type { MkdirTargetResolving } from './mkdir-target-resolving.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import { PosixFileModeCodec } from '@/core/fs/mode/posix-file-mode-codec.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const BASE_MODE = 0o777;

/** Handler implementing the `mkdir` tool. */
export class MkdirHandler implements ToolHandler<MkdirInput> {
  private readonly aliases: InputAliasResolving = new AliasInputResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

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

  public async execute(ctx: Ro<RunContext>, input: Ro<MkdirInput>): Promise<ToolResult> {
    const directories: readonly string[] = this.aliases.directoryPaths(input);
    const mode: number | undefined = MkdirHandler.parseMode(ctx, input);
    const creator: MkdirCreator = new MkdirDirectoryCreator(ctx.runtime);
    const resolver: MkdirTargetResolving = new MkdirPathResolver();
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
      if (outcome.summary.length > ZERO) {
        summaries.push(outcome.summary);
      }
    });
    return this.results.text(summaries.join(''), {
      created: createdAny,
      ...directories.length === ONE ? { path: directories[ZERO] } : {},
      mode: mode ?? null,
      paths: directories,
    });
  }
}
