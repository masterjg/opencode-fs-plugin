import type { CommandEnvVarsResolver } from '../env-vars/command-env-vars-resolver.js';
import type { EnvNameValidator } from '../env-vars/env-name-validator.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Collaborators required by the strict env-file parser. */
export interface EnvFileParserDependencies {
  readonly commandEnvVars: Ro<CommandEnvVarsResolver>;
  readonly nameValidator: Ro<EnvNameValidator>;
}
