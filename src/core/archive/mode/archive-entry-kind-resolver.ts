import type { EntryKind as ArchiveEntryKind } from '../shared/entry-kind.js';

import { IntegerBitwiseOperations } from '@/core/support/integer-bitwise-operations.js';

const OCTAL_170000 = 0o170000;
const OCTAL_040000 = 0o040000;
const OCTAL_120000 = 0o120000;

/** Resolves archive entry kinds from POSIX file-type mode bits. */
export class ArchiveEntryKindResolver {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly directoryType: number = OCTAL_040000;

  private readonly fileTypeMask: number = OCTAL_170000;

  private readonly symlinkType: number = OCTAL_120000;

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
