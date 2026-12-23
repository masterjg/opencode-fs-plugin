import type { FileStats, Input } from './ls-types.js';
import {
  lookupGroup,
  lookupUser,
  num,
} from '../core/fsutil.js';
import { NUMBER_512, TWO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { humanSize } from '../core/format.js';

/**
 * Resolves a numeric id to a name unless numeric mode is set.
 *
 * @param id - Numeric id.
 * @param numeric - Whether to render the raw id.
 * @param lookup - Name lookup function.
 * @returns The owner or group value.
 */
const identityName = async function identityName(
  id: number,
  numeric: boolean,
  lookup: (value: number) => Promise<string>,
): Promise<string> {
  return numeric ? String(id) : await lookup(id);
};

/**
 * Builds the owner and group columns.
 *
 * @param input - Tool input.
 * @param owner - Owner value.
 * @param group - Group value.
 * @returns Owner and group columns.
 */
const identityColumns = function identityColumns(input: DeepReadonly<Input>, owner: string, group: string): string[] {
  const owners: readonly string[] = input.noOwner ?? false ? [] : [owner];
  const groups: readonly string[] = input.noGroup ?? false ? [] : [group];
  return [...owners, ...groups];
};

/**
 * Build the owner and group columns.
 *
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @returns Owner and group columns.
 */
export const ownerColumns = async (stats: DeepReadonly<FileStats>, input: DeepReadonly<Input>): Promise<string[]> => {
  const numeric: boolean = input.numericIds ?? false;
  const owner: string = await identityName(
    num(stats.uid),
    numeric,
    lookupUser,
  );
  const group: string = await identityName(
    num(stats.gid),
    numeric,
    lookupGroup,
  );
  return identityColumns(
    input,
    owner,
    group,
  );
};

/**
 * Render the allocated-block column.
 *
 * @param stats - Entry stats.
 * @param input - Tool input.
 * @returns Block count column.
 */
export const blockSize = (stats: DeepReadonly<FileStats>, input: DeepReadonly<Input>): string => {
  if (input.human ?? false) {
    return humanSize(num(stats.blocks) * NUMBER_512);
  }
  return String(Math.ceil(num(stats.blocks) / TWO));
};
