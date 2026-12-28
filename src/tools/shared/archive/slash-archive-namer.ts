import * as path from 'node:path';
import type { ArchiveNamer } from './archive-namer.js';

/** Slash-normalizing archive member namer. */
export class SlashArchiveNamer implements ArchiveNamer {
  private readonly separator: string = path.sep;

  public name(name: string): string {
    return name.replaceAll(this.separator, '/');
  }
}
