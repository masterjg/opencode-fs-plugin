import * as path from 'node:path';
import {
  assertTarget,
  deepestExistingAncestor,
  readStats,
} from './sandbox-helpers.js';
import {
  NUMBER_40,
  ONE,
  ZERO,
} from './numbers.js';
import { optionalLstat, syscall } from './fsutil.js';
import type { ResolvedTarget, ResolveOptions } from './sandbox.js';
import type { DeepReadonly } from './readonly.js';
import { fs } from './runtime.js';
import { FsError } from './errors.js';

interface SandboxRoots {
  readonly lexicalRoot: string;
  readonly root: string;
  readonly rootSep: string;
}
type Roots = DeepReadonly<SandboxRoots>;
type Resolve = DeepReadonly<ResolveOptions>;
type BasicResolver = (sandbox: Roots, target: string) => Promise<ResolvedTarget>;
type ExistingResolver = (
  sandbox: Roots,
  target: string,
  options?: Resolve,
) => Promise<ResolvedTarget>;
const absoluteFor = function absoluteFor(sandbox: DeepReadonly<SandboxRoots>, target: string): string {
  assertTarget(target);
  return path.resolve(sandbox.root, target);
};
const isWithinRoot = function isWithinRoot(sandbox: DeepReadonly<SandboxRoots>, candidate: string): boolean {
  return candidate === sandbox.root || candidate.startsWith(sandbox.rootSep);
};
const resolvedTarget = function resolvedTarget(
  sandbox: DeepReadonly<SandboxRoots>,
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
  sandbox: DeepReadonly<SandboxRoots>,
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
const createTarget = async function createTarget(
  sandbox: DeepReadonly<SandboxRoots>,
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
const resolveForWriteStep = async function resolveForWriteStep(
  sandbox: DeepReadonly<SandboxRoots>,
  node: string,
  target: string,
  hops: number,
): Promise<ResolvedTarget> {
  const stats: Awaited<ReturnType<typeof fs.lstat>> | undefined = await optionalLstat(node);
  if (typeof stats === 'undefined') {
    const created: ResolvedTarget = await createTarget(
      sandbox,
      node,
      sandbox.root,
      true,
    );
    return { ...created, requested: target };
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

/**
 * Resolves an existing target without following its final symlink.
 *
 * @param sandbox - Sandbox roots.
 * @param target - Requested path.
 * @param options - Resolution options.
 * @returns Resolved target.
 */
export const resolveExistingTarget: ExistingResolver = async (sandbox, target, options = {}) => {
  const abs: string = absoluteFor(sandbox, target);
  if (!(options.allowRoot ?? false) && abs === sandbox.root) {
    throw new FsError(`Blocked: the sandbox root itself (${sandbox.root}) is a hard stop.`, 'outside');
  }
  await readStats(
    fs.lstat,
    abs,
    target,
  );
  const { real, tail }: { real: string; tail: string[] } = await deepestExistingAncestor(path.dirname(abs));
  return resolvedTarget(
    sandbox,
    abs,
    target,
    real,
    tail.length > ZERO || !isWithinRoot(sandbox, real),
  );
};

/**
 * Resolves an existing target following its final symlink.
 *
 * @param sandbox - Sandbox roots.
 * @param target - Requested path.
 * @returns Resolved target.
 */
export const resolveFollowTarget: BasicResolver = async (sandbox, target) => {
  const real: string = await readStats<string>(
    fs.realpath,
    absoluteFor(sandbox, target),
    target,
  );
  return resolvedTarget(
    sandbox,
    real,
    target,
    real,
  );
};

/**
 * Resolves a path that is about to be created.
 *
 * @param sandbox - Sandbox roots.
 * @param target - Requested path.
 * @returns Resolved target.
 */
export const resolveForCreateTarget: BasicResolver = async (sandbox, target) =>
  await createTarget(
    sandbox,
    target,
    sandbox.root,
    true,
  );

/**
 * Resolves the real path a following write reaches.
 *
 * @param sandbox - Sandbox roots.
 * @param target - Requested path.
 * @returns Resolved target.
 */
export const resolveForWriteTarget: BasicResolver = async (sandbox, target) =>
  await resolveForWriteStep(
    sandbox,
    absoluteFor(sandbox, target),
    target,
    ZERO,
  );

/**
 * Resolves the parent of a target that may be created or replaced.
 *
 * @param sandbox - Sandbox roots.
 * @param target - Requested path.
 * @returns Resolved target.
 */
export const resolveParentTarget: BasicResolver = async (sandbox, target) => {
  const { real, tail }: { real: string; tail: string[] } = await deepestExistingAncestor(
    path.dirname(absoluteFor(sandbox, target)),
  );
  const parent: string = tail.length > ZERO ? path.join(real, ...tail) : real;
  return resolvedTarget(
    sandbox,
    parent,
    target,
    real,
  );
};
