import * as path from 'node:path';
import {
  assertTarget,
  deepestExistingAncestor,
} from './sandbox-helpers.js';
import {
  NUMBER_40,
  ONE,
} from './numbers.js';
import { optionalLstat, syscall } from './fsutil.js';
import type { DeepReadonly } from './readonly.js';
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import type { ResolvedTarget } from './sandbox.js';

export interface SandboxRoots {
  readonly lexicalRoot: string;
  readonly root: string;
  readonly rootSep: string;
}
export type Roots = DeepReadonly<SandboxRoots>;

/**
 * Resolves a requested path against the sandbox root.
 * @param sandbox - Sandbox roots.
 * @param target - Requested path.
 * @returns The absolute path under the root.
 */
export const absoluteFor = function absoluteFor(sandbox: Roots, target: string): string {
  assertTarget(target);
  return path.resolve(sandbox.root, target);
};

/**
 * Reports whether a candidate path stays within the sandbox root.
 * @param sandbox - Sandbox roots.
 * @param candidate - Candidate absolute path.
 * @returns True when within the root.
 */
export const isWithinRoot = function isWithinRoot(sandbox: Roots, candidate: string): boolean {
  return candidate === sandbox.root || candidate.startsWith(sandbox.rootSep);
};

/**
 * Builds a resolved target record.
 * @param sandbox - Sandbox roots.
 * @param full - Canonical operation path.
 * @param target - Requested path.
 * @param realAncestor - Real ancestor path.
 * @param outside - Whether the target escapes the root.
 * @returns Resolved target.
 */
export const resolvedTarget = function resolvedTarget(
  sandbox: Roots,
  full: string,
  target: string,
  realAncestor: string,
  outside: boolean = !isWithinRoot(sandbox, realAncestor),
): ResolvedTarget {
  return {
    full,
    outside,
    realAncestor,
    requested: target,
  };
};

const canonicalTarget = async function canonicalTarget(
  sandbox: Roots,
  node: string,
  target: string,
): Promise<ResolvedTarget> {
  const real: string = await syscall(async (): Promise<string> => await fs.realpath(node), 'access');
  return resolvedTarget(
    sandbox,
    real,
    target,
    real,
  );
};

/**
 * Resolves a path that may be created under the remaining ancestor tail.
 * @param sandbox - Sandbox roots.
 * @param target - Requested path.
 * @param base - Base directory.
 * @param allowRoot - Whether the root itself is allowed.
 * @returns Resolved target.
 */
export const createTarget = async function createTarget(
  sandbox: Roots,
  target: string,
  base: string,
  allowRoot: boolean,
): Promise<ResolvedTarget> {
  assertTarget(target);
  const abs: string = path.resolve(base, target);
  if (allowRoot && abs === base) {
    return resolvedTarget(
      sandbox,
      base,
      target,
      base,
      false,
    );
  }
  const { real, tail }: { real: string; tail: string[] } = await deepestExistingAncestor(path.dirname(abs));
  const full: string = path.join(
    real,
    ...tail,
    path.basename(abs),
  );
  return resolvedTarget(
    sandbox,
    full,
    target,
    real,
  );
};

/**
 * Creates a missing write target while preserving the requested path.
 * @param sandbox - Sandbox roots.
 * @param request - Missing node and requested paths.
 * @returns Resolved target.
 */
const createMissingTarget = async (
  sandbox: Roots,
  request: DeepReadonly<{ node: string; target: string }>,
): Promise<ResolvedTarget> => {
  const created: ResolvedTarget = await createTarget(
    sandbox,
    request.node,
    sandbox.root,
    true,
  );
  return { ...created, requested: request.target };
};

/**
 * Resolves one write path step, following existing symlinks.
 * @param sandbox - Sandbox roots.
 * @param node - Current path node.
 * @param target - Original requested path.
 * @param hops - Number of symlink hops already followed.
 * @returns Resolved target.
 */
export const resolveForWriteStep = async function resolveForWriteStep(
  sandbox: Roots,
  node: string,
  target: string,
  hops: number,
): Promise<ResolvedTarget> {
  const stats: Awaited<ReturnType<typeof fs.lstat>> | undefined = await optionalLstat(node);
  if (typeof stats === 'undefined') {
    return await createMissingTarget(sandbox, { node, target });
  }
  if (!stats.isSymbolicLink()) {
    return await canonicalTarget(
      sandbox,
      node,
      target,
    );
  }
  if (hops >= NUMBER_40) {
    throw new FsError(`Too many symbolic links: "${target}".`, 'io');
  }
  const link: string = await syscall(async (): Promise<string> => await fs.readlink(node), 'access');
  return await resolveForWriteStep(
    sandbox,
    path.resolve(path.dirname(node), link),
    target,
    hops + ONE,
  );
};
