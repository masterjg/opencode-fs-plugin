import type { BigIntStats, Stats } from 'node:fs';
import type { Options as CopyOptions } from '@/core/fs/copy/policy/options.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { LimitedOptionalLstatReader } from '@/core/fs/copy/policy/limited-optional-lstat-reader.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SkipRequest } from '@/core/fs/copy/policy/skip-request.js';

const DEFAULT_DEREFERENCE: boolean = true;

const DEFAULT_DISABLED: boolean = false;

const SYMLINK_REFUSAL: string = 'Refusing to write through symbolic link:';

/** Copy policy enforcing symlink, identity, no-clobber, and update rules. */
export class SafeCopyPolicy {
  private readonly dependencies: Ro<CopyPolicyDependencies>;

  private readonly dereferenceDefault: boolean = DEFAULT_DEREFERENCE;

  private readonly disabledDefault: boolean = DEFAULT_DISABLED;

  private readonly symlinkRefusal: string = SYMLINK_REFUSAL;

  public constructor(dependencies: Ro<CopyPolicyDependencies>) {
    this.dependencies = dependencies;
  }

  public assertDistinctFiles(
    src: string,
    stats: Ro<Stats>,
    existing: Ro<Stats | BigIntStats | undefined>,
  ): void {
    if (typeof existing === 'undefined') {
      return;
    }
    if (
      this.dependencies.numbers.toNumber(existing.dev) === this.dependencies.numbers.toNumber(stats.dev)
      && this.dependencies.numbers.toNumber(existing.ino) === this.dependencies.numbers.toNumber(stats.ino)
    ) {
      throw new FsError(`"${src}" and destination are the same file.`, 'invalid');
    }
  }

  public assertNotSymlink(
    dest: string,
    existing: Ro<Stats | BigIntStats | undefined>,
  ): void {
    if (existing?.isSymbolicLink() ?? false) {
      throw new FsError(`${this.symlinkRefusal} "${dest}".`, 'invalid');
    }
  }

  public isLinkCopy(stats: Ro<Stats>, options: Ro<CopyOptions>): boolean {
    return stats.isSymbolicLink() && !(options.dereference ?? this.dereferenceDefault);
  }

  public async shouldSkipExisting(request: Ro<SkipRequest>): Promise<boolean> {
    if (!(request.options.update ?? this.disabledDefault)) {
      return false;
    }
    const destStats: Stats | undefined = await this.dependencies.optionalLstat.read(
      request.dest,
      request.limit,
    );
    if (typeof destStats === 'undefined' || destStats.mtimeMs < request.stats.mtimeMs) {
      return false;
    }
    request.options.onSkip?.();
    return true;
  }

  public skipNoClobber(
    options: Ro<CopyOptions>,
    existing: Ro<Stats | BigIntStats | undefined>,
  ): boolean {
    if (!(options.noClobber ?? this.disabledDefault) || typeof existing === 'undefined') {
      return false;
    }
    options.onSkip?.();
    return true;
  }
}

/** Collaborators required by the safe copy target policy. */
interface CopyPolicyDependencies {
  readonly numbers: Ro<NumericStatConverter>;
  readonly optionalLstat: Ro<LimitedOptionalLstatReader>;
}
