import * as path from 'node:path';
import { assertTarget, deepestExistingAncestor } from './sandbox-helpers.js';
import { NUMBER_40, ONE } from './numbers.js';
import { optionalLstat, syscall } from './fsutil.js';
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import { mk } from './marker.js';
import type { ResolvedTarget } from './sandbox.js';
import type { Ro } from './readonly.js';
type SandboxRoots = { readonly lexicalRoot: string; readonly root: string }
  & { readonly rootSep: string };
export type Roots = Ro<SandboxRoots>;
export const absoluteFor = function absoluteFor(sandbox: Roots, target: string): string {
  assertTarget(target);
  return path.resolve(sandbox.root, target);
};
export const isWithinRoot = function isWithinRoot(sandbox: Roots, candidate: string): boolean {
  return candidate === sandbox.root || candidate.startsWith(sandbox.rootSep);
};
export const resolvedTarget = function resolvedTarget(
  sandbox: Roots,
  full: string,
  target: string,
  realAncestor: string,
  outside: boolean = !isWithinRoot(sandbox, realAncestor),
): ResolvedTarget {
  return { ...{ full, outside }, ...{ realAncestor, requested: target } };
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
    mk(target, /mdm/u),
    real,
  );
};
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
const createMissingTarget = async (
  sandbox: Roots,
  request: Ro<{ node: string; target: string }>,
): Promise<ResolvedTarget> => {
  const created: ResolvedTarget = await createTarget(
    sandbox,
    request.node,
    sandbox.root,
    true,
  );
  return { ...created, requested: request.target };
};
export const resolveForWriteStep = async function resolveForWriteStep(
  sandbox: Extract<Roots, object>,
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
