import * as path from 'node:path';

/** Returns the permission boundary path for a file or directory target. */
export const boundaryFor = function boundaryFor(full: string, kind: 'file' | 'directory'): string {
  if (kind === 'directory') {
    return full;
  }
  return path.dirname(full);
};
