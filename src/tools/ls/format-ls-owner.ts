import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { LsOptions } from './ls-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';
import type { Stats } from 'node:fs';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import { TWO } from '@/core/support/numbers/two.js';

const BLOCK_BYTES = 512;
type OwnerStats = Pick<Stats, 'blocks' | 'gid' | 'uid'>;

/** Formats ls owner, group, and block-size columns. */
export class LsOwnerFormatter {
  private readonly identity: Ro<FileIdentityResolver>;

  private readonly numbers: Ro<StatNumberConverter>;

  private readonly text: Ro<TextUtilities>;

  /** Creates an owner formatter from identity and text services. */
  public constructor(
    identity: Ro<FileIdentityResolver>,
    numbers: Ro<StatNumberConverter>,
    text: Ro<TextUtilities>,
  ) {
    this.identity = identity;
    this.numbers = numbers;
    this.text = text;
  }

  /** Formats the allocated block count column. */
  public blockSize(stats: Ro<OwnerStats>, options: Ro<LsOptions>): string {
    const blocks: number = this.numbers.toNumber(stats.blocks);
    if (options.human ?? false) {
      return this.text.humanSize(blocks * BLOCK_BYTES);
    }
    return String(Math.ceil(blocks / TWO));
  }

  /** Resolves owner and group columns for one entry. */
  public async columns(stats: Ro<OwnerStats>, options: Ro<LsOptions>): Promise<string[]> {
    const numeric: boolean = options.numericIds ?? false;
    const owner: string = await this.identityName(
      this.numbers.toNumber(stats.uid),
      numeric,
      async (value: number): Promise<string> => await this.identity.lookupUser(value),
    );
    const group: string = await this.identityName(
      this.numbers.toNumber(stats.gid),
      numeric,
      async (value: number): Promise<string> => await this.identity.lookupGroup(value),
    );
    return this.identityColumns(options, owner, group);
  }

  /** Filters resolved owner and group columns by omission flags. */
  private identityColumns(options: Ro<LsOptions>, owner: string, group: string): string[] {
    const columns: string[] = [];
    if (!(options.noOwner ?? false)) {
      columns.push(owner);
    }
    if (!(options.noGroup ?? false)) {
      columns.push(group);
    }
    return columns;
  }

  /** Resolves a numeric id or its configured name. */
  private async identityName(
    id: number,
    numeric: boolean,
    lookup: (value: number) => Promise<string>,
  ): Promise<string> {
    if (numeric) {
      return String(id);
    }
    return await lookup(id);
  }
}
