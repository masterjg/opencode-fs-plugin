import type { ExpressionsInput } from './expressions-input.js';
import type { FilesInput } from './files-input.js';
import type { PathInput } from './path-input.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SourcesInput } from './sources-input.js';

/** Resolves singular/plural input aliases into canonical string lists. */
export interface InputAliasResolving {
  readonly directoryPaths: (input: Ro<PathInput>) => readonly string[];
  readonly expressionsFrom: (input: Ro<ExpressionsInput>) => readonly string[];
  readonly filesFrom: (input: Ro<FilesInput>) => readonly string[] | undefined;
  readonly pathsFrom: (input: Ro<PathInput>) => readonly string[] | undefined;
  readonly requiredPaths: (input: Ro<PathInput>, tool: string) => readonly string[];
  readonly sourcesFrom: (input: Ro<SourcesInput>) => readonly string[];
}
