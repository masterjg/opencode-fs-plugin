import { BulkOwnershipApplier } from '@/tools/filesystem/modify/chown/bulk-ownership-applier.js';
import type { Entry as ChownEntry } from '@/tools/filesystem/modify/chown/entry.js';
import { ChownEntryCollector } from '@/tools/filesystem/modify/chown/chown-entry-collector.js';
import type { Input as ChownInput } from '@/tools/filesystem/modify/chown/input.js';
import type { Outcome as ChownOutcome } from '@/tools/filesystem/modify/chown/outcome.js';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import { FileOwnerChanger } from '@/tools/filesystem/modify/chown/file-owner-changer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ownership } from '@/tools/filesystem/modify/chown/ownership.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/**
 * Runtime-backed chown orchestration for targets, walk, and ownership.
 */
export class Applier {
  private readonly collector: ChownEntryCollector;

  private readonly identity: Ro<FileIdentityResolver>;

  private readonly ownership: BulkOwnershipApplier;

  /**
   * Creates the applier instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.identity = new PasswdGroupIdentityResolver(runtime);
    const walker: ConcurrentTreeWalker = new ConcurrentTreeWalker(
      runtime,
      errors,
      new EnvironmentConcurrencyResolver(runtime),
    );
    this.collector = new ChownEntryCollector(walker);
    this.ownership = new BulkOwnershipApplier(new FileOwnerChanger(runtime));
  }

  /**
   * Asserts the exclusive.
   *
   * @param named The named input.
   * @param numeric The numeric input.
   * @param namedLabel The named label input.
   * @param numericLabel The numeric label input.
   */
  private static assertExclusive(
    named: string | undefined,
    numeric: number | undefined,
    namedLabel: string,
    numericLabel: string,
  ): void {
    if (typeof named !== 'undefined' && typeof numeric !== 'undefined') {
      throw new FsError(`${namedLabel} and ${numericLabel} are mutually exclusive.`, 'invalid');
    }
  }

  /**
   * Applies the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async apply(ctx: Ro<RunContext>, input: Ro<ChownInput>): Promise<ChownOutcome> {
    const ownership: Ownership = await this.resolveOwnership(input);
    const entries: ChownEntry[] = await this.collector.collect(ctx, input);
    await ctx.permission.assert(ChownEntryCollector.permissionEntries(ctx, entries));
    await this.ownership.apply({
      ctx,
      entries,
      noDereference: input.noDereference ?? false,
      ownership,
    });
    return {
      changed: entries.length,
      gid: ownership.gid ?? null,
      uid: ownership.uid ?? null,
    };
  }

  /**
   * Resolves the ownership.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async resolveOwnership(input: Ro<ChownInput>): Promise<Ownership> {
    Applier.assertExclusive(
      input.user,
      input.uid,
      'user',
      'uid',
    );
    Applier.assertExclusive(
      input.group,
      input.gid,
      'group',
      'gid',
    );
    const uid: number | undefined = typeof input.user === 'undefined'
      ? input.uid
      : await this.identity.resolveUid(input.user);
    const gid: number | undefined = typeof input.group === 'undefined'
      ? input.gid
      : await this.identity.resolveGid(input.group);
    const hasNoIds: boolean = typeof uid === 'undefined' && typeof gid === 'undefined';
    if (hasNoIds) {
      throw new FsError('at least one of user or group is required.', 'invalid');
    }
    return {
      gid,
      uid,
    };
  }
}
