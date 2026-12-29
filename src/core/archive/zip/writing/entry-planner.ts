import type * as yauzl from 'yauzl';
import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';

import { IntegerBitwiseOperations } from '@/core/support/integer-bitwise-operations.js';

import {
  ArchiveEntryKindResolver as ModeArchiveEntryKindResolver,
} from '@/core/archive/mode/archive-entry-kind-resolver.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { OCTAL_7777 } from '@/core/support/numbers/values/octal-7777.js';
import type { PlannedZipEntry } from './planned-zip-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveMemberPathResolver as SafeArchiveMemberPathResolver,
} from '@/core/archive/safe/archive-member-path-resolver.js';
import { ArchiveTargetPlanner as SafeArchiveTargetPlanner } from '@/core/archive/safe/archive-target-planner.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';
import type { Contents as ZipContents } from '../reading/contents.js';

import { LinkTargetReader as ZipLinkTargetReader } from '../reading/link-target-reader.js';

import type { OverwriteOptions as ZipOverwriteOptions } from './overwrite-options.js';
import { OverwritePolicy as ZipOverwritePolicy } from './overwrite-policy.js';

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
export class EntryPlanner {
  private readonly attributeShift: number = SIXTEEN;

  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly defaultDirectoryMode: number = OCTAL_755;

  private readonly defaultFileMode: number = OCTAL_644;

  private readonly directoryKind: ArchiveEntryKind = DIRECTORY;

  private readonly kinds: ModeArchiveEntryKindResolver = new ModeArchiveEntryKindResolver();

  private readonly links: ZipLinkTargetReader = new ZipLinkTargetReader();

  private readonly modeMask: number = OCTAL_7777;

  private readonly paths: SafeArchiveMemberPathResolver = new SafeArchiveMemberPathResolver();

  private readonly policy: ZipOverwritePolicy = new ZipOverwritePolicy();

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  private readonly targets: SafeArchiveTargetPlanner = new SafeArchiveTargetPlanner();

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
