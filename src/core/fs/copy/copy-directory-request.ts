import type { CopyRun } from './copy-run.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Stats } from 'node:fs';
import type { TreeCopier } from './tree-copier.js';

/** One recursive directory copy request. */
export interface CopyDirectoryRequest extends CopyRun {
  readonly copier: Ro<TreeCopier>;
  readonly dest: string;
  readonly src: string;
  readonly stats: Ro<Stats>;
}
