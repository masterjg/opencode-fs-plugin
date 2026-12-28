import type { CommOptions } from './comm-options.js';
import type { PathPair } from '@/core/contracts/path-pair.js';

/** Input for the comm tool. */
export type CommInput = CommOptions & PathPair;
