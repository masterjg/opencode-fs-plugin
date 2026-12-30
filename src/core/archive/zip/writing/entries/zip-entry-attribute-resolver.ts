import type * as yauzl from 'yauzl';
import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import { EntryDefaults } from '@/core/archive/zip/entry-defaults.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import {
  ArchiveEntryKindResolver as ModeArchiveEntryKindResolver,
} from '@/core/archive/mode/archive-entry-kind-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';

const DIRECTORY: ArchiveEntryKind = 'directory';

const EXTERNAL_ATTRIBUTE_MODE_SHIFT: number = 16;

const NO_UNIX_MODE: number = 0;

const SYMLINK: ArchiveEntryKind = 'symlink';

/**
 * Resolves ZIP entry kinds and permission modes from compressed attributes.
 */
export class ZipEntryAttributeResolver {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly directoryKind: ArchiveEntryKind = DIRECTORY;

  private readonly kinds: ModeArchiveEntryKindResolver = new ModeArchiveEntryKindResolver();

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  /**
   * Handles the entry kind operation.
   *
   * @param entry The entry input.
   * @returns The resulting value.
   */
  public kind(entry: Ro<yauzl.Entry>): ArchiveEntryKind {
    const unixMode: number = this.unixMode(entry);
    if (entry.fileName.endsWith('/')) {
      return this.directoryKind;
    }
    if (unixMode !== NO_UNIX_MODE && this.kinds.resolve(unixMode) === this.symlinkKind) {
      return this.symlinkKind;
    }
    return 'file';
  }

  /**
   * Handles the entry mode operation.
   *
   * @param entry The entry input.
   * @param kind The kind input.
   * @returns The resulting value.
   */
  public mode(entry: Ro<yauzl.Entry>, kind: ArchiveEntryKind): number {
    const unixMode: number = this.unixMode(entry);
    if (unixMode === NO_UNIX_MODE) {
      return kind === this.directoryKind ? EntryDefaults.directoryMode : EntryDefaults.fileMode;
    }
    return this.bitwise.and(unixMode, FileModeMasks.fullPermissions);
  }

  /**
   * Handles the unix mode operation.
   *
   * @param entry The entry input.
   * @returns The resulting value.
   */
  private unixMode(entry: Ro<yauzl.Entry>): number {
    return this.bitwise.shiftRight(entry.externalFileAttributes, EXTERNAL_ATTRIBUTE_MODE_SHIFT);
  }
}
