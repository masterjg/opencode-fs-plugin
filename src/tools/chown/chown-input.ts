import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the `chown` tool. */
export interface ChownInput extends PathsInput {
  readonly gid?: number;
  readonly group?: string;
  readonly noDereference?: boolean;
  readonly paths: readonly string[];
  readonly recursive?: boolean;
  readonly uid?: number;
  readonly user?: string;
}
