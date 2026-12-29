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

/** Runtime-backed mkdir creator with existing-target checks. */
export class DirectoryCreator extends RuntimeService {
  private readonly errors: Ro<ErrnoErrorNormalizer>;

  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  /** Creates a creator backed by the supplied runtime. */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    const errors: ErrnoErrorNormalizer = new ErrnoErrorNormalizer();
    this.errors = errors;
    this.metadata = new RuntimeFileMetadataReader({ errors, runtime });
  }

  private static existing(requested: string, input: Ro<MkdirInput>): MkdirOutcome {
    if (!(input.parents ?? false)) {
      throw new FsError(`Already exists: "${requested}"`, 'exists');
    }
    return {
      created: false,
      summary: `Directory already exists (no-op): ${requested}\n`,
    };
  }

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

  private async pathState(full: string): Promise<PathState> {
    const stats: Stats | undefined = await this.metadata.optionalLstat(full);
    return {
      exists: typeof stats !== 'undefined',
      isDirectory: stats?.isDirectory() ?? false,
    };
  }
}
