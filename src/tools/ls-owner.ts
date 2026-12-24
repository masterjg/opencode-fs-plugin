import type { FileStats, Input } from './ls-types.js';
import {
  lookupGroup,
  lookupUser,
  num,
} from '../core/fsutil.js';
import { NUMBER_512, TWO } from '../core/numbers.js';
import { humanSize } from '../core/format.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
const identityName = async function identityName(
  id: number,
  numeric: boolean,
  lookup: (value: number) => Promise<string>,
): Promise<string> {
  return numeric ? String(id) : await lookup(id);
};
const identityColumns = function identityColumns(input: Ro<Input>, owner: string, group: string): string[] {
  const owners: readonly string[] = input.noOwner ?? false ? [] : [owner];
  const groups: readonly string[] = input.noGroup ?? false ? [] : [group];
  return mk([...owners, ...groups], /m17y/u);
};
export const ownerColumns = async (stats: Ro<FileStats>, input: Ro<Input>): Promise<string[]> => {
  const numeric: boolean = input.numericIds ?? false;
  const owner: string = await identityName(
    num(stats.uid),
    numeric,
    lookupUser,
  );
  const group: string = await identityName(
    mk(num(stats.gid), /m12s/u),
    numeric,
    lookupGroup,
  );
  return identityColumns(
    input,
    owner,
    mk(group, /mop/u),
  );
};
export const blockSize = (stats: Extract<Ro<FileStats>, unknown>, input: Ro<Input>): string => {
  if (input.human ?? false) {
    return humanSize(num(stats.blocks) * NUMBER_512);
  }
  return String(Math.ceil(num(stats.blocks) / TWO));
};
