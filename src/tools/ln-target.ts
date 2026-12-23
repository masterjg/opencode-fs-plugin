import * as path from 'node:path';
import {
  fromErrno,
  isMissing,
} from '../core/errors.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { permissionEntry } from './rm-shared.js';
import type { PermissionEntry } from '../core/permissions.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

/** Options controlling link creation. */
export interface LinkOptions {
  force?: boolean;
  noDereference?: boolean;
  relative?: boolean;
  symbolic?: boolean;
}

/** Link target text with its additional permission entries. */
export interface LinkSource {
  entries: PermissionEntry[];
  text: string;
}

/** Check whether a path is an existing directory. @param full - Path. @returns True for a directory. */
export const isDirectory = async (full: string): Promise<boolean> => {
  try {
    return (await fs.lstat(full)).isDirectory();
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw fromErrno(error, 'access');
    }
    return false;
  }
};

/**
 * Build the symbolic target text for one source.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param linkFull - Resolved link path.
 * @param input - Tool input.
 * @returns Symbolic target text without extra permission entries.
 */
const symbolicSource = (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  linkFull: string,
  input: DeepReadonly<LinkOptions>,
): LinkSource => {
  const target: string = path.resolve(ctx.sandbox.root, requested);
  if (input.relative ?? false) {
    return { entries: [], text: path.relative(path.dirname(linkFull), target) };
  }
  return { entries: [], text: requested };
};

/**
 * Resolve a hard-link source and its permission entry.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param input - Tool input.
 * @returns Source path and permission entry.
 */
const hardLinkSource = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  input: DeepReadonly<LinkOptions>,
): Promise<LinkSource> => {
  const source: ResolvedTarget = input.noDereference ?? false
    ? await ctx.sandbox.resolveExisting(requested)
    : await ctx.sandbox.resolveFollow(requested);
  return {
    entries: [permissionEntry(
      ctx,
      source,
      path.dirname(source.full),
    )],
    text: source.full,
  };
};

/**
 * Remove an existing link target when forcing.
 *
 * @param full - Link path.
 * @returns Resolves once the path is gone or was already missing.
 */
export const removeExisting = async (full: string): Promise<void> => {
  try {
    await fs.unlink(full);
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw fromErrno(error);
    }
  }
};

/**
 * Create the symbolic or hard link.
 *
 * @param linkFull - Resolved link path.
 * @param text - Link target text.
 * @param symbolic - Whether to create a symbolic link.
 * @returns Resolves once the link exists.
 */
export const makeLink = async (linkFull: string, text: string, symbolic: boolean): Promise<void> => {
  try {
    if (symbolic) {
      await fs.symlink(text, linkFull);
      return;
    }
    await fs.link(text, linkFull);
  } catch (error: unknown) {
    throw fromErrno(error);
  }
};

/**
 * Create one link and return its path.
 *
 * @param requested - Requested source path.
 * @param destFull - Resolved destination path.
 * @param joinInto - Whether the destination is a directory to join.
 * @returns Created link path.
 */
export const linkPathFor = (requested: string, destFull: string, joinInto: boolean): string => {
  if (joinInto) {
    return path.join(destFull, path.basename(path.resolve(requested)));
  }
  return destFull;
};

/**
 * Resolves the link target and permission entries for one source.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param linkFull - Resolved link path.
 * @param input - Tool input.
 * @returns The link source.
 */
export const linkSourceFor = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  linkFull: string,
  input: DeepReadonly<LinkOptions>,
): Promise<LinkSource> => {
  if (input.symbolic ?? false) {
    return symbolicSource(
      ctx,
      requested,
      linkFull,
      input,
    );
  }
  return await hardLinkSource(
    ctx,
    requested,
    input,
  );
};
