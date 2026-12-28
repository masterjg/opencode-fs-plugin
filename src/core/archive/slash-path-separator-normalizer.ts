import * as path from 'node:path';

/** Slash-normalizing archive member namer. */
export class SlashPathSeparatorNormalizer {
  private readonly separator: string = path.sep;

  public name(name: string): string {
    return name.replaceAll(this.separator, '/');
  }
}
