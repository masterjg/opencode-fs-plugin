import type { FileModeCodec } from '../mode/file-mode-codec.js';
import type { ModeStatView } from './mode-stat-view.js';
import type { ModeStringFormatter } from './mode-string-formatter.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { StatNumberConverter } from './stat-number-converter.js';

/** Formats stat modes by combining numeric coercion and a mode codec. */
export class StatModeStringFormatter implements ModeStringFormatter {
  private readonly codec: Ro<FileModeCodec>;

  private readonly numbers: Ro<StatNumberConverter>;

  public constructor(codec: Ro<FileModeCodec>, numbers: Ro<StatNumberConverter>) {
    this.codec = codec;
    this.numbers = numbers;
  }

  public format(stats: Ro<ModeStatView>): string {
    return this.codec.format(this.numbers.toNumber(stats.mode));
  }
}
