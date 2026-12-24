import * as path from 'node:path';
import { isSubpath } from '../src/core/fsutil.js';
import { NO_VALUE } from '../src/core/absent.js';
import { realpathSync } from 'node:fs';

/** Reports whether a path resolves to the running Node binary. */
const isNodeBinary = function isNodeBinary(candidate: string, binary: string): boolean {
  try {
    return realpathSync(candidate) === binary;
  } catch {
    return false;
  }
};

/** Finds the install prefix that owns the running Node binary. The command sandbox grants exec on the executable'... */
const nodeCommandPaths = function nodeCommandPaths(): readonly string[] {
  const binary: string = realpathSync(process.execPath);
  const boundary: string = path.parse(binary).root;
  let directory: string = path.dirname(binary);
  let prefix: string | undefined;
  while (directory !== boundary) {
    const candidate: string = path.join(
      directory,
      'bin',
      'node',
    );
    if (isNodeBinary(candidate, binary)) {
      prefix = directory;
    }
    directory = path.dirname(directory);
  }
  return prefix === NO_VALUE ? [] : [prefix];
};

const NODE_COMMAND_PATHS: readonly string[] = nodeCommandPaths();

/** Resolves the trusted command roots for a test context. */
export const commandPathsFor = function commandPathsFor(
  root: string,
  configured: readonly string[] | undefined,
  grantNode: boolean,
): readonly string[] {
  const declared: readonly string[] = configured ?? [];
  if (!grantNode) {
    return declared;
  }
  return [...declared, ...NODE_COMMAND_PATHS.filter((prefix: string): boolean => !isSubpath(root, prefix))];
};
