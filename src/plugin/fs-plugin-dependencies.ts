import type { RegistrationContextFactory } from './registration-context-factory.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { SandboxFactory } from '../core/sandbox/sandbox-factory.js';
import type { SandboxRootResolver } from './sandbox-root-resolver.js';
import type { ToolBatchRegistrar } from './tool-batch-registrar.js';

/** Collaborators required by the filesystem plugin entrypoint. */
export interface FsPluginDependencies {
  readonly registrationContextFactory: Ro<RegistrationContextFactory>;
  readonly rootResolver: Ro<SandboxRootResolver>;
  readonly sandboxFactory: Ro<SandboxFactory>;
  readonly toolRegistrar: Ro<ToolBatchRegistrar>;
}
