import * as path from 'node:path';

/**
 * Slash-normalizing archive member namer.
 */
export class SlashPathSeparatorNormalizer {
  private readonly separator: string = path.sep;

  /**
   * Handles the name operation.
   *
   * @param name The name input.
   * @returns The resulting value.
   */
  public name(name: string): string {
    return name.replaceAll(this.separator, '/');
  }
}
