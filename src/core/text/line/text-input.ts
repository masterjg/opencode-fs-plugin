import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { Line as TextLine } from './line.js';

/** Line-decoded input stream plus its resolved targets. */
export interface TextInput {
  readonly stream: AsyncIterable<TextLine>;
  readonly targets: readonly InputTarget[];
}
