import type { Algorithm as HashAlgorithm } from '@/tools/filesystem/inspect/hash/algorithm.js';

const ASSIGNMENT = ' = ';

const SEPARATOR = '  ';

/**
 * Formats checksum output lines for files and standard input.
 */
export class FormatHash {
  private readonly assignment: string = ASSIGNMENT;

  private readonly separator: string = SEPARATOR;

  /**
   * Formats one checksum line with optional BSD tags.
   *
   * @param algorithm The algorithm input.
   * @param requested The requested input.
   * @param digest The digest input.
   * @param tag The tag input.
   * @returns The resulting value.
   */
  public line(algorithm: HashAlgorithm, requested: string, digest: string, tag: boolean): string {
    if (tag) {
      return `${algorithm.toUpperCase()} (${requested})${this.assignment}${digest}`;
    }
    return `${digest}${this.separator}${requested}`;
  }
}
