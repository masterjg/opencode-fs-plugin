import type { Options as CommOptions } from './options.js';
import type { PathPair } from '@/core/contracts/path-pair.js';

/** Input for the comm tool. */
export type Input = CommOptions & PathPair;
