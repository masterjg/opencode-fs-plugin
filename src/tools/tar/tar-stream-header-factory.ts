import type * as tar from 'tar-stream';
import type { ArchiveNamer } from '@/tools/shared/archive/archive-namer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SlashArchiveNamer } from '@/tools/shared/archive/slash-archive-namer.js';
import type { TarStreamHeaderCreating } from './tar-stream-header-creating.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OCTAL_644 = 0o644;

/** Creates default tar headers for inline or stdin-created archive entries. */
export class TarStreamHeaderFactory implements TarStreamHeaderCreating {
  private readonly defaultMode: number = OCTAL_644;

  private readonly namer: Ro<ArchiveNamer> = new SlashArchiveNamer();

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
