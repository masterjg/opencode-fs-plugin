import type { BitwiseOperations } from '../../support/bitwise/bitwise-operations.js';
import type { FsCallRunner } from '../paths/fs-call-runner.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import type { StatNumberConverter } from '../paths/stat-number-converter.js';

/** Collaborators required by the metadata preserver. */
export interface ModeTimeMetadataPreserverDependencies {
  readonly bitwise: Ro<BitwiseOperations>;
  readonly calls: Ro<FsCallRunner>;
  readonly numbers: Ro<StatNumberConverter>;
  readonly runtime: Ro<Runtime>;
}
