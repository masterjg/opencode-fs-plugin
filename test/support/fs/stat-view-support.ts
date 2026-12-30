import type { FileTypeStats } from '@/core/fs/paths/metadata/file-type-stats.js';

/**
 * Handles the stat for operation.
 *
 * @param kind The kind input.
 * @returns The resulting value.
 */
const statFor = (kind: string): FileTypeStats => ({
  /**
   * Checks the block device condition.
   *
   * @returns The resulting value.
   */
  isBlockDevice: (): boolean => kind === 'block',

  /**
   * Checks the character device condition.
   *
   * @returns The resulting value.
   */
  isCharacterDevice: (): boolean => kind === 'character',

  /**
   * Checks the directory condition.
   *
   * @returns The resulting value.
   */
  isDirectory: (): boolean => kind === 'directory',

  /**
   * Checks the fifo condition.
   *
   * @returns The resulting value.
   */
  isFIFO: (): boolean => kind === 'fifo',

  /**
   * Checks the file condition.
   *
   * @returns The resulting value.
   */
  isFile: (): boolean => kind === 'file',

  /**
   * Checks the socket condition.
   *
   * @returns The resulting value.
   */
  isSocket: (): boolean => kind === 'socket',

  /**
   * Checks the symbolic link condition.
   *
   * @returns The resulting value.
   */
  isSymbolicLink: (): boolean => kind === 'symlink',
});

/**
 * Shared synthetic file-type stat fixtures.
 */
export const statViewSupport = { statFor };
