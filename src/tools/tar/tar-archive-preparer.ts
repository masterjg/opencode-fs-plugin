import type { ArchiveInputResolving } from '@/tools/shared/archive/archive-input-resolving.js';
import type { ArchivePathGranting } from '@/tools/shared/archive/archive-path-granting.js';
import { ArchivePathPermissionGranter } from '@/tools/shared/archive/archive-path-permission-granter.js';
import { ArchiveTargetModeResolver } from '@/tools/shared/archive/archive-target-mode-resolver.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import picomatch from 'picomatch';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TarArchivePlan } from './tar-archive-plan.js';
import type { TarArchivePreparing } from './tar-archive-preparing.js';
import type { TarInput } from './tar-input.js';

const GZIP_ARCHIVE: RegExp = /\.(?:tgz|tar\.gz)$/iu;

/** Prepares tar archive resolution, compression inference, excludes, and grants. */
export class TarArchivePreparer implements TarArchivePreparing {
  private readonly gzipArchive: RegExp = GZIP_ARCHIVE;

  private readonly inputs: Ro<ArchiveInputResolving> = new ArchiveTargetModeResolver();

  private readonly permissions: Ro<ArchivePathGranting> = new ArchivePathPermissionGranter();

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
