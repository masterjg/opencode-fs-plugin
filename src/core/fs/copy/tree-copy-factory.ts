import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import type { TreeCopier } from './tree-copier.js';

/** Creates recursive tree copiers bound to one runtime. */
export interface TreeCopyFactory {
  readonly create: (runtime: Ro<Runtime>) => TreeCopier;
}
