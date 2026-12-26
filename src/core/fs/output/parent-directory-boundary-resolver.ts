import * as path from 'node:path';
import type { OutputBoundaryResolver } from './output-boundary-resolver.js';

/** Boundary resolver returning the containing directory of an output file. */
export class ParentDirectoryBoundaryResolver implements OutputBoundaryResolver {
  private readonly nodePath: typeof path = path;

  public resolve(full: string): string {
    return this.nodePath.dirname(full);
  }
}
