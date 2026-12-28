import type * as yauzl from 'yauzl';
import type { ArchiveEntryKind } from '@/core/archive/archive-entry-kind.js';
import type { ArchiveEntryKindResolving } from '@/core/archive/archive-entry-kind-resolving.js';
import type { ArchiveTargetPlanning } from '@/core/archive/archive-target-planning.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import type { MemberPathResolving } from '@/core/archive/member-path-resolving.js';
import { ModeArchiveEntryKindResolver } from '@/core/archive/mode-archive-entry-kind-resolver.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import type { PlannedZipEntry } from './planned-zip-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberPathResolver } from '@/core/archive/safe-archive-member-path-resolver.js';
import { SafeArchiveTargetPlanner } from '@/core/archive/safe-archive-target-planner.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import { ZERO } from '@/core/support/numbers/zero.js';
import type { ZipContents } from './zip-contents.js';
import type { ZipEntryOverwritePolicy } from './zip-entry-overwrite-policy.js';
import { ZipLinkTargetReader } from './zip-link-target-reader.js';
import type { ZipLinkTargetReading } from './zip-link-target-reading.js';
import type { ZipOverwriteOptions } from './zip-overwrite-options.js';
import { ZipOverwritePolicy } from './zip-overwrite-policy.js';
import type { ZipPlanning } from './zip-planning.js';

const OCTAL_644 = 0o644;
const OCTAL_755 = 0o755;
const DIRECTORY: ArchiveEntryKind = 'directory';
const SYMLINK: ArchiveEntryKind = 'symlink';

interface ZipPlanContext {
  readonly ctx: Ro<RunContext>;
  readonly input: Ro<ZipOverwriteOptions>;
  readonly plannedPaths: Set<string>;
  readonly root: string;
  readonly zip: Ro<ZipContents>;
}

interface PlannedZipFields {
  readonly kind: ArchiveEntryKind;
  readonly mode: number;
  readonly name: string;
  readonly target: ResolvedTarget;
}

/** Plans ZIP extraction entries with overwrite and path-safety checks. */
export class ZipEntryPlanner implements ZipPlanning {
  private readonly attributeShift: number = SIXTEEN;

  private readonly bitwise: Ro<IntegerBitwiseOperations> = new IntegerBitwiseOperations();

  private readonly defaultDirectoryMode: number = OCTAL_755;

  private readonly defaultFileMode: number = OCTAL_644;

  private readonly directoryKind: ArchiveEntryKind = DIRECTORY;

  private readonly kinds: Ro<ArchiveEntryKindResolving> = new ModeArchiveEntryKindResolver();

  private readonly links: Ro<ZipLinkTargetReading> = new ZipLinkTargetReader();

  private readonly modeMask: number = OCTAL_7777;

  private readonly paths: Ro<MemberPathResolving> = new SafeArchiveMemberPathResolver();

  private readonly policy: Ro<ZipEntryOverwritePolicy> = new ZipOverwritePolicy();

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  private readonly targets: Ro<ArchiveTargetPlanning> = new SafeArchiveTargetPlanner();

  private readonly zero: number = ZERO;

  public async plan(
    ctx: Ro<RunContext>,
    zip: Ro<ZipContents>,
    input: Ro<ZipOverwriteOptions>,
    root: string,
  ): Promise<PlannedZipEntry[]> {
    const planned: PlannedZipEntry[] = [];
    const state: Ro<ZipPlanContext> = {
      ctx,
      input,
      plannedPaths: new Set<string>(),
      root,
      zip,
    };
    await ctx.tasks.eachSequential(zip.entries, async (entry: Ro<yauzl.Entry>): Promise<void> => {
      const item: Ro<PlannedZipEntry> | undefined = await this.plannedEntry(state, entry);
      if (typeof item !== 'undefined') {
        planned.push(item);
      }
    });
    return planned;
  }

  private entryKind(entry: Ro<yauzl.Entry>): ArchiveEntryKind {
    const unixMode: number = this.unixMode(entry);
    if (entry.fileName.endsWith('/')) {
      return this.directoryKind;
    }
    if (unixMode !== this.zero && this.kinds.resolve(unixMode) === this.symlinkKind) {
      return this.symlinkKind;
    }
    return 'file';
  }

  private entryMode(entry: Ro<yauzl.Entry>, kind: ArchiveEntryKind): number {
    const unixMode: number = this.unixMode(entry);
    if (unixMode === this.zero) {
      return kind === this.directoryKind ? this.defaultDirectoryMode : this.defaultFileMode;
    }
    return this.bitwise.and(unixMode, this.modeMask);
  }

  private async plannedEntry(
    plan: Ro<ZipPlanContext>,
    entry: Ro<yauzl.Entry>,
  ): Promise<PlannedZipEntry | undefined> {
    const fields: PlannedZipFields | undefined = await this.plannedFields(plan, entry);
    if (typeof fields === 'undefined') {
      return NO_VALUE;
    }
    const linkname: string | undefined = fields.kind === this.symlinkKind
      ? await this.links.read(plan.zip.file, entry)
      : NO_VALUE;
    plan.plannedPaths.add(fields.target.full);
    return {
      entry,
      kind: fields.kind,
      linkname,
      mode: fields.mode,
      name: fields.name,
      target: fields.target,
    };
  }

  private async plannedFields(
    plan: Ro<ZipPlanContext>,
    entry: Ro<yauzl.Entry>,
  ): Promise<PlannedZipFields | undefined> {
    const name: string | undefined = this.paths.resolve(entry.fileName);
    if (typeof name === 'undefined') {
      return NO_VALUE;
    }
    const kind: ArchiveEntryKind = this.entryKind(entry);
    const target: ResolvedTarget = await this.targets.plan(
      plan.ctx,
      plan.root,
      name,
      kind,
    );
    if (await this.skipped(
      plan,
      kind,
      target.full,
    )) {
      return NO_VALUE;
    }
    return {
      kind,
      mode: this.entryMode(entry, kind),
      name,
      target,
    };
  }

  private async skipped(
    plan: Ro<ZipPlanContext>,
    kind: ArchiveEntryKind,
    full: string,
  ): Promise<boolean> {
    return kind !== this.directoryKind
      && await this.policy.shouldSkip(
        plan.ctx,
        plan.input,
        full,
        plan.plannedPaths,
      );
  }

  private unixMode(entry: Ro<yauzl.Entry>): number {
    return this.bitwise.shiftRight(entry.externalFileAttributes, this.attributeShift);
  }
}
