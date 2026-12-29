import type { PathsInput } from '@/core/input/paths-input.js';
import type { ZipCreationInput } from '@/core/archive/zip/writing/creation-input.js';

/** Input for the `zip` tool. */
export interface ZipInput extends ZipCreationInput, PathsInput {}
