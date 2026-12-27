import type { CatInput } from './cat-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Formats one cat input line and decides whether it receives a line number. */
export interface CatLineFormatting {
  readonly format: (
    text: string,
    newline: boolean,
    input: Ro<CatInput>,
  ) => string;
  readonly shouldNumber: (text: string, input: Ro<CatInput>) => boolean;
}
