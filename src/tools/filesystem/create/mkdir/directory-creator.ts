import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Input as MkdirInput } from '@/tools/filesystem/create/mkdir/input.js';
import type { Outcome as MkdirOutcome } from '@/tools/filesystem/create/mkdir/outcome.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';

interface PathState {
  readonly exists: boolean;
  readonly isDirectory: boolean;
}

/**
 * Runtime-backed mkdir creator with existing-target checks.
 */
export class DirectoryCreator extends RuntimeService {
  private readonly errors: Ro<ErrnoErrorNormalizer>;

  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  /**
   * Creates a creator backed by the supplied runtime.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    const errors: ErrnoErrorNormalizer = new ErrnoErrorNormalizer();
    this.errors = errors;
    this.metadata = new RuntimeFileMetadataReader({ errors, runtime });
  }

  /**
   * Handles the existing operation.
   *
   * @param requested The requested input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static existing(requested: string, input: Ro<MkdirInput>): MkdirOutcome {
    if (!(input.parents ?? false)) {
      throw new FsError(`Already exists: "${requested}"`, 'exists');
    }
    return {
      created: false,
      summary: `Directory already exists (no-op): ${requested}\n`,
    };
  }

  /**
   * Creates the configured value.
   *
   * @param requested The requested input.
   * @param target The target input.
   * @param input The input argument.
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public async create(
    requested: string,
    target: Ro<ResolvedTarget>,
    input: Ro<MkdirInput>,
    mode: number | undefined,
  ): Promise<MkdirOutcome> {
    const state: PathState = await this.pathState(target.full);
    if (state.exists && state.isDirectory) {
      return DirectoryCreator.existing(requested, input);
    }
    if (state.exists) {
      throw new FsError(`Already exists and is not a directory: "${requested}"`, 'exists');
    }
    await this.makeDirectory(
      target.full,
      input.parents ?? false,
      mode,
    );
    return {
      created: true,
      summary: input.verbose ?? false ? `Directory created: ${requested}\n` : '',
    };
  }

  /**
   * Creates the directory.
   *
   * @param full The full input.
   * @param recursive The recursive input.
   * @param mode The mode input.
   */
  private async makeDirectory(full: string, recursive: boolean, mode: number | undefined): Promise<void> {
    const options: { readonly mode?: number; readonly recursive: boolean } = typeof mode === 'undefined'
      ? { recursive }
      : {
        mode,
        recursive,
      };
    try {
      await this.runtime.fs.mkdir(full, options);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }

  /**
   * Handles the path state operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  private async pathState(full: string): Promise<PathState> {
    const stats: Stats | undefined = await this.metadata.optionalLstat(full);
    return {
      exists: typeof stats !== 'undefined',
      isDirectory: stats?.isDirectory() ?? false,
    };
  }
}
