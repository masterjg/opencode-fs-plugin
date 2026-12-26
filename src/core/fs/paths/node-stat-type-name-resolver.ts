import type { FileTypeNameResolver } from './file-type-name-resolver.js';
import type { FileTypeStats } from './file-type-stats.js';
import type { Ro } from '../../support/readonly/ro.js';

const BLOCK_NAME = 'block special file';
const CHARACTER_NAME = 'character special file';
const UNKNOWN_NAME = 'unknown';

/** Node stat predicate resolver producing GNU-style type names. */
export class NodeStatTypeNameResolver implements FileTypeNameResolver {
  private readonly blockName: string = BLOCK_NAME;

  private readonly characterName: string = CHARACTER_NAME;

  private readonly unknownName: string = UNKNOWN_NAME;

  public resolve(stats: Ro<FileTypeStats>): string {
    if (stats.isDirectory()) {
      return 'directory';
    }
    if (stats.isSymbolicLink()) {
      return 'symbolic link';
    }
    if (stats.isFile()) {
      return 'regular file';
    }
    if (stats.isFIFO()) {
      return 'fifo';
    }
    if (stats.isSocket()) {
      return 'socket';
    }
    return this.resolveSpecial(stats);
  }

  private resolveSpecial(stats: Ro<FileTypeStats>): string {
    if (stats.isCharacterDevice()) {
      return this.characterName;
    }
    if (stats.isBlockDevice()) {
      return this.blockName;
    }
    return this.unknownName;
  }
}
