import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { TextLine } from './line.js';

/** Line-decoded input stream plus its resolved targets. */
export interface LineTextInput {
  readonly stream: AsyncIterable<TextLine>;
  readonly targets: readonly InputTarget[];
}
