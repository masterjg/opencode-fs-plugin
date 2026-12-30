import type { Run as CopyRun } from '@/core/fs/copy/operations/run.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';
import type { TreeCopier } from '@/core/fs/copy/operations/tree-copier.js';

/**
 * One recursive directory copy request.
 */
export interface DirectoryRequest extends CopyRun {
  readonly copier: Ro<TreeCopier>;
  readonly dest: string;
  readonly src: string;
  readonly stats: Ro<Stats>;
}
