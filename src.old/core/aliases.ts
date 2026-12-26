import { FsError } from './errors.js';
import { NO_VALUE } from './absent.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';

interface PathInput {
  path?: string;
  paths?: string[];
}
const one = function one(value: string | undefined): string[] | undefined {
  return typeof value === 'undefined' ? NO_VALUE : [value];
};
const aliasList = (singular: string | undefined, list: readonly string[] | undefined): string[] | undefined => {
  if (typeof list === 'undefined') {
    return one(singular);
  }
  return [...list];
};
const requireList = (paths: readonly string[] | undefined, message: string): string[] => {
  if (typeof paths === 'undefined' || paths.length === ZERO) {
    throw new FsError(message, 'invalid');
  }
  return [...paths];
};
export const pathsFrom = (input: Ro<PathInput>): string[] | undefined => aliasList(input.path, input.paths);
export const requiredPaths = (
  input: Ro<PathInput>,
  tool: string,
): string[] => requireList(pathsFrom(input), `${tool} needs paths: [...]`);
export const sourcesFrom = (
  input: Ro<{ source?: string; sources?: string[] }>,
): string[] => aliasList(input.source, input.sources) ?? [];
export const expressionsFrom = (
  input: Ro<{ expression?: string; expressions?: string[] }>,
): string[] => aliasList(input.expression, input.expressions) ?? [];
export const filesFrom = (input: Ro<{
  files?: string[];
  path?: string;
  paths?: string[];
}>): string[] | undefined => {
  if (typeof input.files === 'undefined') {
    return pathsFrom(input);
  }
  return [...input.files];
};
export const directoryPaths = (input: Ro<PathInput>): string[] => {
  if (typeof input.path !== 'undefined' && typeof input.paths !== 'undefined') {
    throw new FsError('mkdir accepts path or paths, not both', 'invalid');
  }
  return requireList(pathsFrom(input), 'mkdir needs path or paths');
};
