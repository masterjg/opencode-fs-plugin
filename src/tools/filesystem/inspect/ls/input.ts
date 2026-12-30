import type { Options as LsOptions } from '@/tools/filesystem/inspect/ls/options.js';
import type { PathInput } from '@/core/input/path-input.js';

/**
 * Input for the ls tool, including path aliases and listing flags.
 */
export type Input = LsOptions & PathInput;
