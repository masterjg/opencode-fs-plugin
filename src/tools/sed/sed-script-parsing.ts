import type { SedSubstitution } from './sed-substitution.js';

/** Parses sed substitution scripts into executable substitutions. */
export interface SedScriptParsing {
  readonly parse: (script: string, extended: boolean) => SedSubstitution;
}
