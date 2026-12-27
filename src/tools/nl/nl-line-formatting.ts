import type { NlInput } from './nl-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';

/** Formats nl output rows and decides which lines receive numbers. */
export interface NlLineFormatting {
  readonly format: (
    line: Ro<TextLine>,
    value: number,
    input: Ro<NlInput>,
    numbered: boolean,
  ) => string;
  readonly shouldNumber: (line: Ro<TextLine>, all: boolean) => boolean;
}
