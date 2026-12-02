import { FsError } from "./errors.js";

/** Input that accepts a singular path alias beside the canonical array. */
interface PathInput { path?: string; paths?: string[] }

/**
 * Wraps one optional singular alias in an array.
 *
 * @param value - Singular alias value.
 * @returns A one-element array, or undefined when unset.
 */
function one(value: string | undefined): string[] | undefined {
  return value === undefined ? undefined : [value];
}

/** Accept a singular `path` wherever a tool normally takes `paths`.
 *
 * @param input - Tool input.
 * @returns The alias list, or undefined when neither field is set.
 */
export function pathsFrom(input: PathInput): string[] | undefined {
  return input.paths ?? one(input.path);
}

/**
 * Resolves the non-empty path list a tool call requires.
 *
 * @param input - Tool input.
 * @param tool - Tool name used in the error.
 * @returns The non-empty path list.
 */
export function requiredPaths(input: PathInput, tool: string): string[] {
  const paths: string[] | undefined = pathsFrom(input);
  if (paths === undefined || paths.length === 0) throw new FsError(`${tool} needs paths: [...]`, "invalid");
  return paths;
}

/** Accept a singular `source` wherever a tool normally takes `sources`.
 *
 * @param input - Tool input.
 * @returns The source list; empty when neither field is set.
 */
export function sourcesFrom(input: { source?: string; sources?: string[] }): string[] {
  return input.sources ?? one(input.source) ?? [];
}

/** Accept a singular `expression` beside the canonical `expressions` array.
 *
 * @param input - Tool input.
 * @returns The expression list; empty when neither field is set.
 */
export function expressionsFrom(input: { expression?: string; expressions?: string[] }): string[] {
  return input.expressions ?? one(input.expression) ?? [];
}

/** Accept `paths` as an alias for `files`; canonical `files` wins.
 *
 * @param input - Tool input.
 * @returns The file list, or undefined when no alias is set.
 */
export function filesFrom(input: { files?: string[]; path?: string; paths?: string[] }): string[] | undefined {
  return input.files ?? pathsFrom(input);
}

/** `mkdir` accepts one `path` or a `paths` array, but not both.
 *
 * @param input - Tool input.
 * @returns The non-empty directory path list.
 */
export function directoryPaths(input: PathInput): string[] {
  if (input.path !== undefined && input.paths !== undefined) throw new FsError("mkdir accepts path or paths, not both", "invalid");
  const paths: string[] | undefined = pathsFrom(input);
  if (paths === undefined || paths.length === 0) throw new FsError("mkdir needs path or paths", "invalid");
  return paths;
}
