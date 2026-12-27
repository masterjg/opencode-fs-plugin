import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { TextLine } from './text-line.js';

/** Line-decoded input stream plus its resolved targets. */
export interface LineTextInput {
  readonly stream: AsyncIterable<TextLine>;
  readonly targets: readonly InputTarget[];
}
