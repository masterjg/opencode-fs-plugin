import type * as tar from 'tar-stream';
import type { ArchivePathSeparatorNormalizing } from '@/core/archive/archive-path-separator-normalizing.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/slash-path-separator-normalizer.js';
import type { TarStreamHeaderCreating } from './tar-stream-header-creating.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OCTAL_644 = 0o644;

/** Creates default tar headers for inline or stdin-created archive entries. */
export class TarStreamHeaderFactory implements TarStreamHeaderCreating {
  private readonly defaultMode: number = OCTAL_644;

  private readonly namer: Ro<ArchivePathSeparatorNormalizing> = new SlashPathSeparatorNormalizer();

  private readonly zero: number = ZERO;

  public create(name: string, size: number): tar.Header {
    return {
      devmajor: this.zero,
      devminor: this.zero,
      gid: this.zero,
      gname: '',
      linkname: '',
      mode: this.defaultMode,
      mtime: new Date(),
      name: this.namer.name(name),
      size,
      type: 'file',
      uid: this.zero,
      uname: '',
    };
  }
}
