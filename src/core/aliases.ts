import type { DeepReadonly } from './readonly.js';
import { FsError } from './errors.js';
import { NO_VALUE } from './absent.js';
import { ZERO } from './numbers.js';

/** Input that accepts a singular path alias beside the canonical array. */
interface PathInput {
  path?: string;
  paths?: string[];
}

/**
 * Wraps one optional singular alias in an array.
 *
 * @param value - Singular alias value.
 * @returns A one-element array, or undefined when unset.
 */
const one = function one(value: string | undefined): string[] | undefined {
  return typeof value === 'undefined' ? NO_VALUE : [value];
};

/**
 * Resolves an optional singular alias and canonical list field.
 *
 * @param singular - Singular alias value.
 * @param list - Canonical list value.
 * @returns The list, or undefined when neither field is set.
 */
const aliasList = (singular: string | undefined, list: readonly string[] | undefined): string[] | undefined => {
  if (typeof list === 'undefined') {
    return one(singular);
  }
  return [...list];
};

/**
 * Requires a non-empty path list.
 *
 * @param paths - Candidate list.
 * @param message - Error message when empty.
 * @returns The non-empty list.
 */
const requireList = (paths: readonly string[] | undefined, message: string): string[] => {
  if (typeof paths === 'undefined' || paths.length === ZERO) {
    throw new FsError(message, 'invalid');
  }
  return [...paths];
};

/**
 * Accept a singular `path` wherever a tool normally takes `paths`.
 *
 * @param input - Tool input.
 * @returns The alias list, or undefined when neither field is set.
 */
export const pathsFrom = (input: DeepReadonly<PathInput>): string[] | undefined => aliasList(input.path, input.paths);

/**
 * Resolves the non-empty path list a tool call requires.
 *
 * @param input - Tool input.
 * @param tool - Tool name used in the error.
 * @returns The non-empty path list.
 */
export const requiredPaths = (
  input: DeepReadonly<PathInput>,
  tool: string,
): string[] => requireList(pathsFrom(input), `${tool} needs paths: [...]`);

/**
 * Accept a singular `source` wherever a tool normally takes `sources`.
 *
 * @param input - Tool input.
 * @returns The source list; empty when neither field is set.
 */
export const sourcesFrom = (
  input: DeepReadonly<{ source?: string; sources?: string[] }>,
): string[] => aliasList(input.source, input.sources) ?? [];

/**
 * Accept a singular `expression` beside the canonical `expressions` array.
 *
 * @param input - Tool input.
 * @returns The expression list; empty when neither field is set.
 */
export const expressionsFrom = (
  input: DeepReadonly<{ expression?: string; expressions?: string[] }>,
): string[] => aliasList(input.expression, input.expressions) ?? [];

/**
 * Accept `paths` as an alias for `files`; canonical `files` wins.
 *
 * @param input - Tool input.
 * @returns The file list, or undefined when no alias is set.
 */
export const filesFrom = (
  input: DeepReadonly<{
    files?: string[];
    path?: string;
    paths?: string[];
  }>,
): string[] | undefined => {
  if (typeof input.files === 'undefined') {
    return pathsFrom(input);
  }
  return [...input.files];
};

/**
 * `mkdir` accepts one `path` or a `paths` array, but not both.
 *
 * @param input - Tool input.
 * @returns The non-empty directory path list.
 */
export const directoryPaths = (input: DeepReadonly<PathInput>): string[] => {
  if (typeof input.path !== 'undefined' && typeof input.paths !== 'undefined') {
    throw new FsError('mkdir accepts path or paths, not both', 'invalid');
  }
  return requireList(pathsFrom(input), 'mkdir needs path or paths');
};
