import type * as tar from 'tar-stream';

import { SlashPathSeparatorNormalizer } from '@/core/archive/members/slash-path-separator-normalizer.js';

import { ZERO } from '@/core/support/numbers/digits/zero.js';

const OCTAL_644 = 0o644;

/** Creates default tar headers for inline or stdin-created archive entries. */
export class TarStreamHeaderFactory {
  private readonly defaultMode: number = OCTAL_644;

  private readonly namer: SlashPathSeparatorNormalizer = new SlashPathSeparatorNormalizer();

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
