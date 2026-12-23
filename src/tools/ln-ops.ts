import * as path from 'node:path';
import {
  type LinkOptions,
  linkPathFor,
  type LinkSource,
  linkSourceFor,
  makeLink,
  removeExisting,
} from './ln-target.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import type { PermissionEntry } from '../core/permissions.js';
import { permissionEntry } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

/**
 * Resolve and install one link path.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param link - Link path.
 * @param input - Tool input.
 * @returns Resolves once the link exists.
 */
const installLink = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  link: string,
  input: DeepReadonly<LinkOptions>,
): Promise<void> => {
  const linkTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(link);
  const entries: PermissionEntry[] = [permissionEntry(
    ctx,
    linkTarget,
    path.dirname(linkTarget.full),
  )];
  const source: LinkSource = await linkSourceFor(
    ctx,
    requested,
    linkTarget.full,
    input,
  );
  entries.push(...source.entries);
  await ctx.permission.assert(entries);
  if (input.force ?? false) {
    await removeExisting(linkTarget.full);
  }
  await makeLink(
    linkTarget.full,
    source.text,
    input.symbolic ?? false,
  );
};

/**
 * Create one link and return its path.
 *
 * @param ctx - Run context.
 * @param requested - Requested source path.
 * @param destFull - Resolved destination path.
 * @param joinInto - Whether the destination is a directory to join.
 * @param input - Tool input.
 * @returns Created link path.
 */
const createLink = async (
  ctx: DeepReadonly<RunContext>,
  requested: string,
  destFull: string,
  joinInto: boolean,
  input: DeepReadonly<LinkOptions>,
): Promise<string> => {
  const link: string = linkPathFor(
    requested,
    destFull,
    joinInto,
  );
  await installLink(
    ctx,
    requested,
    link,
    input,
  );
  return link;
};

/**
 * Create every link for the requested sources.
 *
 * @param ctx - Run context.
 * @param sourcePaths - Requested source paths.
 * @param destFull - Resolved destination path.
 * @param joinInto - Whether to join into the destination directory.
 * @param input - Tool input.
 * @returns Created link paths in source order.
 */
export const createLinks = async (
  ctx: DeepReadonly<RunContext>,
  sourcePaths: readonly string[],
  destFull: string,
  joinInto: boolean,
  input: DeepReadonly<LinkOptions>,
): Promise<string[]> => {
  const created: string[] = [];
  await eachSequential(sourcePaths, async (requested): Promise<void> => {
    created.push(await createLink(
      ctx,
      requested,
      destFull,
      joinInto,
      input,
    ));
  });
  return created;
};
