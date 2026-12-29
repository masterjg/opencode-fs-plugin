import type { FileTypeStats } from '@/core/fs/paths/metadata/file-type-stats.js';

const statFor = (kind: string): FileTypeStats => ({
  isBlockDevice: (): boolean => kind === 'block',
  isCharacterDevice: (): boolean => kind === 'character',
  isDirectory: (): boolean => kind === 'directory',
  isFIFO: (): boolean => kind === 'fifo',
  isFile: (): boolean => kind === 'file',
  isSocket: (): boolean => kind === 'socket',
  isSymbolicLink: (): boolean => kind === 'symlink',
});

/** Shared synthetic file-type stat fixtures. */
export const statViewSupport = { statFor };
