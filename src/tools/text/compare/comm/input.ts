import type { Options as CommOptions } from '@/tools/text/compare/comm/options.js';
import type { PathPair } from '@/core/contracts/path-pair.js';

/**
 * Input for the comm tool.
 */
export type Input = CommOptions & PathPair;
