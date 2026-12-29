import type { Algorithm as HashAlgorithm } from '@/tools/filesystem/inspect/hash/algorithm.js';

const ASSIGNMENT = ' = ';

const SEPARATOR = '  ';

/** Formats checksum output lines for files and standard input. */
export class FormatHash {
  private readonly assignment: string = ASSIGNMENT;

  private readonly separator: string = SEPARATOR;

  /** Formats one checksum line with optional BSD tags. */
  public line(algorithm: HashAlgorithm, requested: string, digest: string, tag: boolean): string {
    if (tag) {
      return `${algorithm.toUpperCase()} (${requested})${this.assignment}${digest}`;
    }
    return `${digest}${this.separator}${requested}`;
  }
}
