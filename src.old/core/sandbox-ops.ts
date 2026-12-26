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
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';

type Resolve = Ro<ResolveOptions>;
type BasicResolver = (sandbox: Roots, target: string) => Promise<ResolvedTarget>;
type ExistingResolver = (
  sandbox: Roots,
  target: string,
  options?: Resolve,
) => Promise<ResolvedTarget>;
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
export const resolveForCreateTarget: BasicResolver = async (sandbox, target) => await createTarget(
  sandbox,
  target,
  sandbox.root,
  true,
);
export const resolveForWriteTarget: BasicResolver = async (sandbox, target) => await resolveForWriteStep(
  sandbox,
  absoluteFor(sandbox, target),
  target,
  ZERO,
);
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
