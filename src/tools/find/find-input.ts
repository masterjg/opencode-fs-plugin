import type { FindAction } from './find-action.js';
import type { FindMatchType } from './find-match-type.js';
import type { PathInput } from '@/core/input/path-input.js';

/** Input accepted by the find tool. */
export interface FindInput extends PathInput {
  readonly action?: FindAction;
  readonly empty?: boolean;
  readonly follow?: boolean;
  readonly fstype?: string;
  readonly gid?: number;
  readonly group?: string;
  readonly ilname?: string;
  readonly iname?: string;
  readonly inum?: number;
  readonly iregex?: string;
  readonly links?: string;
  readonly lname?: string;
  readonly maxDepth?: number;
  readonly minDepth?: number;
  readonly mmin?: string;
  readonly mtime?: string;
  readonly name?: string;
  readonly newer?: string;
  readonly newerXY?: string;
  readonly pathPattern?: string;
  readonly perm?: string;
  readonly print0?: boolean;
  readonly printf?: string;
  readonly recursive?: boolean;
  readonly regex?: string;
  readonly samefile?: string;
  readonly size?: string;
  readonly sort?: boolean;
  readonly type?: FindMatchType;
  readonly uid?: number;
  readonly user?: string;
}
