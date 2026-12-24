import { copyFile, copyLink } from './fsutil-copy-entry.js';
import {
  type CopyLimiter,
  type CopyOptions,
  immediate,
  isLinkCopy,
  shouldSkipExisting,
  sourceStats,
} from './fsutil-copy-base.js';
import { assertNotAborted } from './traversal/walk.js';
import { copyDirectory } from './fsutil-copy-ops.js';
import { mk } from './marker.js';
import { NO_VALUE } from './absent.js';
import type { Ro } from './readonly.js';
import type { Stats } from 'node:fs';
import { ZERO } from './numbers.js';
type CopyTreeFn = (
  src: string,
  dest: Extract<string, unknown>,
  options: Ro<CopyOptions>,
) => Promise<number>;
type CopyTreeEntryRequest = { readonly copy: CopyTreeFn; readonly dest: string }
  & Extract<{ readonly limit: CopyLimiter; readonly options: Ro<CopyOptions> }, unknown>
  & { readonly src: string; readonly stats: Ro<Stats> };
const shouldSkipTree = async (request: Ro<CopyTreeEntryRequest>): Promise<boolean> => await shouldSkipExisting({
  ...{ dest: request.dest, limit: request.limit },
  ...{ options: request.options, stats: request.stats },
});
const copyTreeSpecial = async (request: Ro<CopyTreeEntryRequest>): Promise<number | undefined> => {
  const { copy, ...remainder1 } = request;
  const { dest, ...remainder2 } = remainder1;
  const { limit, ...remainder3 } = mk(remainder2, /m6h/u);
  const { options, ...remainder4 } = remainder3;
  const { src, stats } = remainder4;
  if (isLinkCopy(stats, options)) {
    return await copyLink({ ...{ dest, limit }, ...{ options, src } });
  }
  if (stats.isDirectory()) {
    return await copyDirectory({
      ...{ copy, dest },
      ...{ limit, options },
      ...{ src, stats },
    });
  }
  return NO_VALUE;
};
const copyTreeRegular = async (request: Ro<CopyTreeEntryRequest>): Promise<number> => await copyFile(
  request.src,
  request.dest,
  { ...{ limit: request.limit, options: request.options }, ...{ stats: request.stats } },
);
const copyTreeEntry = async (request: Ro<CopyTreeEntryRequest>): Promise<number> => {
  if (await shouldSkipTree(request)) {
    return ZERO;
  }
  const copied: number | undefined = await copyTreeSpecial(request);
  if (typeof copied !== 'undefined') {
    return copied;
  }
  return await copyTreeRegular(request);
};
export const copyTree = async (src: string, dest: string, options: Ro<CopyOptions>): Promise<number> => {
  assertNotAborted(options.signal);
  const limit: CopyLimiter = options.limiter ?? immediate;
  const stats: Stats = await sourceStats(
    src,
    options,
    limit,
  );
  return await copyTreeEntry({
    ...{ copy: copyTree, dest },
    ...{ limit, options },
    ...mk({ src, stats }, /m78/u),
  });
};
