import type { CommandEnvVarsResolver } from './env-vars/command-env-vars-resolver.js';
import type { CommandPathResolver } from './command-path-resolver.js';
import type { EnvFileSourceResolver } from './env-file-source-resolver.js';
import type { Ro } from '../support/readonly/ro.js';

/** Collaborators required by the validated command-option resolver. */
export interface CommandOptionResolverDependencies {
  readonly envFileResolver: Ro<EnvFileSourceResolver>;
  readonly envVarsResolver: Ro<CommandEnvVarsResolver>;
  readonly pathResolver: Ro<CommandPathResolver>;
}
