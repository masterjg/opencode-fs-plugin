import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';

const DIRECTORY_FILE_TYPE = 0o040000;

const FILE_TYPE_MASK = 0o170000;

const SYMLINK_FILE_TYPE = 0o120000;

/**
 * Resolves archive entry kinds from POSIX file-type mode bits.
 */
export class ArchiveEntryKindResolver {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly directoryType: number = DIRECTORY_FILE_TYPE;

  private readonly fileTypeMask: number = FILE_TYPE_MASK;

  private readonly symlinkType: number = SYMLINK_FILE_TYPE;

  /**
   * Resolves the configured value.
   *
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public resolve(mode: number): ArchiveEntryKind {
    const type: number = this.bitwise.and(mode, this.fileTypeMask);
    if (type === this.directoryType) {
      return 'directory';
    }
    if (type === this.symlinkType) {
      return 'symlink';
    }
    return 'file';
  }
}
