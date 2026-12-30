
import {
  PathPermissionGranter as ArchivePathPermissionGranter,
} from '@/core/archive/checks/path-permission-granter.js';
import { TargetModeResolver as ArchiveTargetModeResolver } from '@/core/archive/extraction/target-mode-resolver.js';
import { NO_VALUE } from '@/core/no-value.js';
import picomatch from 'picomatch';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Plan as TarArchivePlan } from '@/tools/archive/tar/archive/plan.js';
import type { Input as TarInput } from '@/tools/archive/tar/input.js';

const GZIP_ARCHIVE: RegExp = /\.(?:tgz|tar\.gz)$/iu;

/**
 * Prepares tar archive resolution, compression inference, excludes, and grants.
 */
export class Preparer {
  private readonly gzipArchive: RegExp = GZIP_ARCHIVE;

  private readonly inputs: ArchiveTargetModeResolver = new ArchiveTargetModeResolver();

  private readonly permissions: ArchivePathPermissionGranter = new ArchivePathPermissionGranter();

  /**
   * Prepares the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async prepare(ctx: Ro<RunContext>, input: Ro<TarInput>): Promise<TarArchivePlan> {
    const archive: ResolvedTarget = await this.inputs.resolve(ctx, input);
    const useGzip: boolean = input.gzip ?? this.gzipArchive.test(input.archive);
    const excludes: ((value: string) => boolean) | undefined
      = typeof input.exclude === 'undefined'
        ? NO_VALUE
        : picomatch([...input.exclude], {
          basename: true,
          dot: true,
        });
    if (input.mode !== 'create') {
      await this.permissions.grant(ctx, archive);
    }
    return {
      archive,
      excludes,
      useGzip,
    };
  }
}
