import type { FileModeCodec } from '@/core/fs/mode/file-mode-codec.js';
import type { ModeStatView } from '@/core/fs/paths/metadata/mode-stat-view.js';

import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';

/** Formats stat modes by combining numeric coercion and a mode codec. */
export class StatModeStringFormatter {
  private readonly codec: Ro<FileModeCodec>;

  private readonly numbers: NumericStatConverter;

  public constructor(codec: Ro<FileModeCodec>, numbers: NumericStatConverter) {
    this.codec = codec;
    this.numbers = numbers;
  }

  public format(stats: Ro<ModeStatView>): string {
    return this.codec.format(this.numbers.toNumber(stats.mode));
  }
}
