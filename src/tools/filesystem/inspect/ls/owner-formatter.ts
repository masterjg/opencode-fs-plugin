import { ByteUnits } from '@/core/byte-units.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { Options as LsOptions } from '@/tools/filesystem/inspect/ls/options.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';
import type { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const BLOCK_BYTES = 512;

const BLOCKS_PER_KIBIBYTE = ByteUnits.bytesPerKibibyte / BLOCK_BYTES;
type OwnerStats = Pick<Stats, 'blocks' | 'gid' | 'uid'>;

interface OwnerFormatterServices {
  readonly identity: Ro<FileIdentityResolver>;
  readonly numbers: NumericStatConverter;
  readonly text: Ro<UnicodeTextUtilities>;
}

/**
 * Formats ls owner, group, and block-size columns.
 */
export class OwnerFormatter {
  private readonly services: OwnerFormatterServices;

  /**
   * Creates an owner formatter from identity and text services.
   *
   * @param identity The identity input.
   * @param numbers The numbers input.
   * @param text The text input.
   */
  public constructor(
    identity: Ro<FileIdentityResolver>,
    numbers: NumericStatConverter,
    text: Ro<UnicodeTextUtilities>,
  ) {
    this.services = OwnerFormatter.composeServices(
      identity,
      numbers,
      text,
    );
  }

  /**
   * Bundles constructor collaborators into one service record.
   *
   * @param identity The identity input.
   * @param numbers The numbers input.
   * @param text The text input.
   * @returns The resulting value.
   */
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

  /**
   * Filters resolved owner and group columns by omission flags.
   *
   * @param options The options input.
   * @param owner The owner input.
   * @param group The group input.
   * @returns The resulting value.
   */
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

  /**
   * Resolves a numeric id or its configured name.
   *
   * @param id The id input.
   * @param numeric The numeric input.
   * @param lookup The lookup input.
   * @returns The resulting value.
   */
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

  /**
   * Formats the allocated block count column.
   *
   * @param stats The stats input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public blockSize(stats: Ro<OwnerStats>, options: Ro<LsOptions>): string {
    const blocks: number = this.services.numbers.toNumber(stats.blocks);
    if (options.human ?? false) {
      return this.services.text.humanSize(blocks * BLOCK_BYTES);
    }
    return String(Math.ceil(blocks / BLOCKS_PER_KIBIBYTE));
  }

  /**
   * Resolves owner and group columns for one entry.
   *
   * @param stats The stats input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async columns(stats: Ro<OwnerStats>, options: Ro<LsOptions>): Promise<string[]> {
    const numeric: boolean = options.numericIds ?? false;
    const owner: string = await OwnerFormatter.identityName(
      this.services.numbers.toNumber(stats.uid),
      numeric,
      async (value: number): Promise<string> => await this.services.identity.lookupUser(value),
    );
    const group: string = await OwnerFormatter.identityName(
      this.services.numbers.toNumber(stats.gid),
      numeric,
      async (value: number): Promise<string> => await this.services.identity.lookupGroup(value),
    );
    return OwnerFormatter.identityColumns(
      options,
      owner,
      group,
    );
  }
}
