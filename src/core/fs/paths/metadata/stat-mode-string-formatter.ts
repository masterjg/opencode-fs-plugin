import type { FileModeCodec } from '@/core/fs/mode/file-mode-codec.js';
import type { ModeStatView } from '@/core/fs/paths/metadata/mode-stat-view.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Formats stat modes by combining numeric coercion and a mode codec.
 */
export class StatModeStringFormatter {
  private readonly codec: Ro<FileModeCodec>;

  private readonly numbers: NumericStatConverter;

  /**
   * Creates the stat mode string formatter instance.
   *
   * @param codec The codec input.
   * @param numbers The numbers input.
   */
  public constructor(codec: Ro<FileModeCodec>, numbers: NumericStatConverter) {
    this.codec = codec;
    this.numbers = numbers;
  }

  /**
   * Formats the configured value.
   *
   * @param stats The stats input.
   * @returns The resulting value.
   */
  public format(stats: Ro<ModeStatView>): string {
    return this.codec.format(this.numbers.toNumber(stats.mode));
  }
}
