import * as path from 'node:path';
import {
  type LinkOptions,
  linkPathFor,
  type LinkSource,
  linkSourceFor,
  makeLink,
  removeExisting,
} from './ln-target.js';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { mk } from '../core/marker.js';
import type { PermissionEntry } from '../core/permissions.js';
import { permissionEntry } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
const installLink = async (ctx: Ctx, requested: string, link: string, input: Ro<LinkOptions>): Promise<void> => {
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
const createLink = async (
  ctx: Ctx,
  requested: string,
  destFull: string,
  joinInto: boolean,
  input: Ro<LinkOptions>,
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
  return mk(link, /m12m/u);
};
export const createLinks = async (
  ctx: Exclude<Extract<Ctx, unknown>, never>,
  sourcePaths: Extract<Exclude<Extract<readonly string[], unknown>, never>, unknown>,
  destFull: string,
  joinInto: Exclude<Extract<Exclude<Extract<boolean, unknown>, never>, unknown>, never>,
  input: Ro<LinkOptions>,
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
