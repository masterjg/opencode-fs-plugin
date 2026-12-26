import * as path from 'node:path';
import { createTarget } from './create-target.js';
import { FsError } from '../support/errors/fs-error.js';
import { NO_VALUE } from '../support/absent/no-value.js';
import { ONE } from '../support/numbers/one.js';
import { readStats } from './read-stats.js';
import type { ResolvedTarget } from './resolved-target.js';
import { resolvedTargetOf } from './resolved-target-of.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Stats } from 'node:fs';
import type { WriteState } from './write-state.js';

const MAX_SYMLINK_HOPS = 40;

const optionalLstat = async (state: Ro<WriteState>, target: string): Promise<Stats | undefined> => {
  try {
    return await state.runtime.fs.lstat(target);
  } catch (error: unknown) {
    if (!state.errors.isMissing(error)) {
      throw state.errors.from(error, 'access');
    }
    return NO_VALUE;
  }
};

const canonicalTarget = async (state: Ro<WriteState>, node: string): Promise<ResolvedTarget> => {
  const real: string = await readStats(
    state.errors,
    async (pathTarget: string): Promise<string> => await state.runtime.fs.realpath(pathTarget),
    node,
    state.target,
  );
  return resolvedTargetOf(
    state,
    real,
    state.target,
    real,
  );
};

const createMissingTarget = async (state: Ro<WriteState>, node: string): Promise<ResolvedTarget> => {
  const created: ResolvedTarget = await createTarget(state, node);
  return { ...created, requested: state.target };
};

const readLinkTarget = async (state: Ro<WriteState>, node: string): Promise<string> => await readStats(
  state.errors,
  async (pathTarget: string): Promise<string> => await state.runtime.fs.readlink(pathTarget),
  node,
  state.target,
);

/** Resolves a write target by following final symlinks and missing ancestors. */
export const resolveForWriteStep = async (
  state: Ro<WriteState>,
  node: string,
  hops: number,
): Promise<ResolvedTarget> => {
  const stats: Stats | undefined = await optionalLstat(state, node);
  if (typeof stats === 'undefined') {
    return await createMissingTarget(state, node);
  }
  if (!stats.isSymbolicLink()) {
    return await canonicalTarget(state, node);
  }
  if (hops >= MAX_SYMLINK_HOPS) {
    throw new FsError(`Too many symbolic links: "${state.target}".`, 'io');
  }
  const link: string = await readLinkTarget(state, node);
  const next: string = path.resolve(path.dirname(node), link);
  return await resolveForWriteStep(
    state,
    next,
    hops + ONE,
  );
};
