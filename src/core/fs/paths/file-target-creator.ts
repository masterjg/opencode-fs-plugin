import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import type { Sandbox } from '../../sandbox/sandbox.js';
import type { Stats } from 'node:fs';

/** Creates missing file targets and reads their resulting metadata. */
export interface FileTargetCreator {
  readonly create: (
    runtime: Ro<Runtime>,
    sandbox: Ro<Sandbox>,
    full: string,
    requested: string,
  ) => Promise<Stats>;
}
