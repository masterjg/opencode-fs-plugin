import type { FileTypeStats } from './file-type-stats.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Resolves human-readable filesystem entry type names from stats. */
export interface FileTypeNameResolver {
  readonly resolve: (stats: Ro<FileTypeStats>) => string;
}
