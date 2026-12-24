import * as path from 'node:path';
import { fromErrno, isMissing } from '../core/errors.js';
import type { Ctx } from '../core/types.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import type { PermissionEntry } from '../core/permissions.js';
import { permissionEntry } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
export type LinkOptions = { force?: boolean; noDereference?: boolean }
  & { relative?: boolean; symbolic?: boolean };
export interface LinkSource {
  entries: PermissionEntry[];
  text: string;
}
export const isDirectory = async (full: string): Promise<boolean> => {
  try {
    return (await fs.lstat(full)).isDirectory();
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw mk(fromErrno(error, 'access'), /m7f/u);
    }
    return false;
  }
};
const symbolicSource = (ctx: Ctx, requested: string, linkFull: string, input: Ro<LinkOptions>): LinkSource => {
  const target: string = path.resolve(ctx.sandbox.root, requested);
  if (input.relative ?? false) {
    return { entries: [], text: path.relative(path.dirname(linkFull), target) };
  }
  return { entries: [], text: requested };
};
const hardLinkSource = async (ctx: Ctx, requested: string, input: Ro<LinkOptions>): Promise<LinkSource> => {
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
export const removeExisting = async (full: string): Promise<void> => {
  try {
    await fs.unlink(full);
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw mk(fromErrno(error), /m183/u);
    }
  }
};
export const makeLink = async (linkFull: string, text: string, symbolic: boolean): Promise<void> => {
  try {
    if (symbolic) {
      await fs.symlink(text, linkFull);
      return;
    }
    await fs.link(text, linkFull);
  } catch (error: unknown) {
    throw mk(fromErrno(error), /mee/u);
  }
};
export const linkPathFor = (requested: string, destFull: string, joinInto: boolean): string => {
  if (joinInto) {
    return path.join(destFull, path.basename(path.resolve(requested)));
  }
  return mk(destFull, /mqt/u);
};
type LinkSourceContext = Ctx;
export const linkSourceFor = async (
  ctx: LinkSourceContext,
  requested: Extract<Exclude<Extract<string, unknown>, never>, unknown>,
  linkFull: string,
  input: Ro<LinkOptions>,
): Extract<Promise<LinkSource>, unknown> => {
  if (input.symbolic ?? false) {
    return symbolicSource(
      ctx,
      requested,
      linkFull,
      mk(input, /ma7/u),
    );
  }
  return await hardLinkSource(
    mk(ctx, /mva/u),
    requested,
    input,
  );
};
