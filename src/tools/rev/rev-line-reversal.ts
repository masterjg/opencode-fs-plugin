import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextLine } from '@/core/text/text-line.js';

/** Reverses one decoded line while preserving its newline marker. */
export interface RevLineReversal {
  readonly reverse: (line: Ro<TextLine>) => string;
}
