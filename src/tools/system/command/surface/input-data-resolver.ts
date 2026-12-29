import type { Input as CommandInput } from './input.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Resolves stdin bytes from pipeline input or explicit command input. */
export interface InputDataResolver {
  readonly resolve: (
    input: Ro<CommandInput>,
    io: Ro<IO>,
  ) => Promise<Buffer | undefined>;
}
