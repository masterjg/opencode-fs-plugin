import * as path from 'node:path';
import {
  absoluteFor,
  createTarget,
  isWithinRoot,
  resolvedTarget,
  resolveForWriteStep,
  type Roots,
} from './sandbox-targets.js';
import { deepestExistingAncestor, readStats } from './sandbox-helpers.js';
import type { ResolvedTarget, ResolveOptions } from './sandbox.js';
import type { DeepReadonly } from './readonly.js';
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import { ZERO } from './numbers.js';

type Resolve = DeepReadonly<ResolveOptions>;
type BasicResolver = (sandbox: Roots, target: string) => Promise<ResolvedTarget>;
type ExistingResolver = (
  sandbox: Roots,
  target: string,
  options?: Resolve,
) => Promise<ResolvedTarget>;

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
export const resolveForCreateTarget: BasicResolver = async (sandbox, target) => await createTarget(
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
export const resolveForWriteTarget: BasicResolver = async (sandbox, target) => await resolveForWriteStep(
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
