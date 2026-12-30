import type * as tar from 'tar-stream';
import { SlashPathSeparatorNormalizer } from '@/core/archive/members/slash-path-separator-normalizer.js';
import { TarHeaderDefaults } from '@/tools/archive/tar/tar-header-defaults.js';

const DEFAULT_ENTRY_MODE = 0o644;

const NO_OWNER_ID = 0;

/**
 * Creates default tar headers for inline or stdin-created archive entries.
 */
export class StreamHeaderFactory {
  private readonly defaultEntryMode: number = DEFAULT_ENTRY_MODE;

  private readonly namer: SlashPathSeparatorNormalizer = new SlashPathSeparatorNormalizer();

  /**
   * Creates the configured value.
   *
   * @param name The name input.
   * @param size The size input.
   * @returns The resulting value.
   */
  public create(name: string, size: number): tar.Header {
    return {
      devmajor: TarHeaderDefaults.noDeviceNumber,
      devminor: TarHeaderDefaults.noDeviceNumber,
      gid: NO_OWNER_ID,
      gname: '',
      linkname: '',
      mode: this.defaultEntryMode,
      mtime: new Date(),
      name: this.namer.name(name),
      size,
      type: 'file',
      uid: NO_OWNER_ID,
      uname: '',
    };
  }
}
