import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { LsOptions } from './options.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';
import { TWO } from '@/core/support/numbers/digits/two.js';
import type { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';

const BLOCK_BYTES = 512;
type OwnerStats = Pick<Stats, 'blocks' | 'gid' | 'uid'>;

interface OwnerFormatterServices {
  readonly identity: Ro<FileIdentityResolver>;
  readonly numbers: NumericStatConverter;
  readonly text: Ro<UnicodeTextUtilities>;
}

/** Formats ls owner, group, and block-size columns. */
export class LsOwnerFormatter {
  private readonly services: OwnerFormatterServices;

  /** Creates an owner formatter from identity and text services. */
  public constructor(
    identity: Ro<FileIdentityResolver>,
    numbers: NumericStatConverter,
    text: Ro<UnicodeTextUtilities>,
  ) {
    this.services = LsOwnerFormatter.composeServices(
      identity,
      numbers,
      text,
    );
  }

  /** Bundles constructor collaborators into one service record. */
  private static composeServices(
    identity: Ro<FileIdentityResolver>,
    numbers: NumericStatConverter,
    text: Ro<UnicodeTextUtilities>,
  ): OwnerFormatterServices {
    return {
      identity,
      numbers,
      text,
    };
  }

  /** Filters resolved owner and group columns by omission flags. */
  private static identityColumns(options: Ro<LsOptions>, owner: string, group: string): string[] {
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
  private static async identityName(
    id: number,
    numeric: boolean,
    lookup: (value: number) => Promise<string>,
  ): Promise<string> {
    if (numeric) {
      return String(id);
    }
    return await lookup(id);
  }

  /** Formats the allocated block count column. */
  public blockSize(stats: Ro<OwnerStats>, options: Ro<LsOptions>): string {
    const blocks: number = this.services.numbers.toNumber(stats.blocks);
    if (options.human ?? false) {
      return this.services.text.humanSize(blocks * BLOCK_BYTES);
    }
    return String(Math.ceil(blocks / TWO));
  }

  /** Resolves owner and group columns for one entry. */
  public async columns(stats: Ro<OwnerStats>, options: Ro<LsOptions>): Promise<string[]> {
    const numeric: boolean = options.numericIds ?? false;
    const owner: string = await LsOwnerFormatter.identityName(
      this.services.numbers.toNumber(stats.uid),
      numeric,
      async (value: number): Promise<string> => await this.services.identity.lookupUser(value),
    );
    const group: string = await LsOwnerFormatter.identityName(
      this.services.numbers.toNumber(stats.gid),
      numeric,
      async (value: number): Promise<string> => await this.services.identity.lookupGroup(value),
    );
    return LsOwnerFormatter.identityColumns(
      options,
      owner,
      group,
    );
  }
}
