import type { CutInput } from './cut-input.js';
import type { CutMode } from './cut-mode.js';
import type { CutRange } from './cut-range.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';

/** Cuts one decoded line by selected fields, characters, or bytes. */
export interface CutRangeSelecting {
  readonly cutLine: (
    line: Ro<TextLine>,
    mode: CutMode,
    ranges: readonly CutRange[],
    input: Ro<CutInput>,
  ) => string;
}
