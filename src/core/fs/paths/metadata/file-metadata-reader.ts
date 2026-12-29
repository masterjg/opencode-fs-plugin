import type { CodedError } from '../../../support/errors/coded-error.js';
import type { Gate as PermissionGate } from '../../../permissions/gate/gate.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { Sandbox } from '../../../sandbox/lifecycle/sandbox.js';
import type { Stats } from 'node:fs';

/** Reads existence, link, reference, and metadata facts for paths. */
export interface FileMetadataReader {
  readonly exists: (full: string) => Promise<boolean>;
  readonly optionalLstat: (target: string) => Promise<Stats | undefined>;
  readonly pathExists: (target: string) => Promise<boolean>;
  readonly realpathOr: (target: string, missing: () => CodedError) => Promise<string>;
  readonly referenceStats: (
    sandbox: Ro<Sandbox>,
    permission: Ro<PermissionGate>,
    reference: string,
  ) => Promise<Stats>;
  readonly symlinkReferent: (
    sandbox: Ro<Sandbox>,
    requested: string,
  ) => Promise<{ readonly dev: number; readonly ino: number } | undefined>;
}
