import * as path from 'node:path';
import type { ArchivePathSeparatorNormalizing } from './archive-path-separator-normalizing.js';

/** Slash-normalizing archive member namer. */
export class SlashPathSeparatorNormalizer implements ArchivePathSeparatorNormalizing {
  private readonly separator: string = path.sep;

  public name(name: string): string {
    return name.replaceAll(this.separator, '/');
  }
}
