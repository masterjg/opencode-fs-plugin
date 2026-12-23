import * as path from 'node:path';
import { isSubpath } from '../src/core/fsutil.js';
import { NO_VALUE } from '../src/core/absent.js';
import { realpathSync } from 'node:fs';

/**
 * Reports whether a path resolves to the running Node binary.
 *
 * @param candidate - Candidate binary path.
 * @param binary - Resolved running binary path.
 * @returns True when the candidate resolves to the running binary.
 */
const isNodeBinary = function isNodeBinary(candidate: string, binary: string): boolean {
  try {
    return realpathSync(candidate) === binary;
  } catch {
    return false;
  }
};

/**
 * Finds the install prefix that owns the running Node binary.
 *
 * The command sandbox grants exec on the executable's directory and its parent
 * only. That covers distributions whose `bin/` and `lib/` are siblings, but not
 * split installs such as Homebrew, where the runtime libraries live in sibling
 * formula directories. Walking to the highest non-root ancestor whose
 * `bin/node` resolves to the running binary reproduces the prefix the runtime
 * `commandPaths` option grants, so tests use the same Node as the plugin.
 *
 * @returns Absolute prefixes, empty when unknown.
 */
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

/**
 * Resolves the trusted command roots for a test context.
 *
 * @param root - Sandbox root.
 * @param configured - Configured command paths.
 * @param grantNode - Whether to append the running Node prefix.
 * @returns Trusted command roots.
 */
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
