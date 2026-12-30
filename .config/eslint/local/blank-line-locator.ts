import type { Ro } from '../../../src/core/readonly/ro.js';
import { SequenceIndexes } from '../../../src/core/sequence-indexes.js';
import type { SourceCode } from 'eslint';

interface LineSpan {
  readonly endLine: number;
  readonly startLine: number;
}

interface BlankGroup {
  readonly endLine: number;
  readonly startLine: number;
}

interface LocatedToken {
  readonly loc?: {
    readonly end: { readonly line: number };
    readonly start: { readonly line: number };
  } | null | undefined;
}

/**
 * Locates blank and comment-adjacent lines within source code.
 */
export class BlankLineLocator {
  /**
   * Finds line numbers immediately before or after comments.
   *
   * @param sourceCode The source code input.
   * @returns The adjacent line numbers.
   */
  public static adjacentCommentLines(sourceCode: Ro<SourceCode>): Set<number> {
    const adjacent: Set<number> = new Set();
    for (const comment of sourceCode.getAllComments()) {
      const startLine = comment.loc?.start.line;
      const endLine = comment.loc?.end.line;
      if (typeof startLine === 'number' && typeof endLine === 'number') {
        adjacent.add(startLine - SequenceIndexes.next);
        adjacent.add(endLine + SequenceIndexes.next);
      }
    }
    return adjacent;
  }

  /**
   * Groups sorted blank line numbers into consecutive runs.
   *
   * @param blankLines The blank lines input.
   * @returns The resulting value.
   */
  public static groupBlankLines(blankLines: readonly number[]): BlankGroup[] {
    const groups: BlankGroup[] = [];
    let current: BlankGroup | undefined;
    for (const lineNumber of blankLines) {
      if (typeof current === 'undefined') {
        current = { endLine: lineNumber, startLine: lineNumber };
        continue;
      }
      if (lineNumber === current.endLine + SequenceIndexes.next) {
        current = { endLine: lineNumber, startLine: current.startLine };
        continue;
      }
      groups.push({ endLine: current.endLine, startLine: current.startLine });
      current = { endLine: lineNumber, startLine: lineNumber };
    }
    if (typeof current !== 'undefined') {
      groups.push({ endLine: current.endLine, startLine: current.startLine });
    }
    return groups;
  }

  /**
   * Returns line numbers lying inside multiline tokens or comments.
   *
   * @param sourceCode The source code input.
   * @returns The resulting value.
   */
  public static multilineTokenLines(sourceCode: Ro<SourceCode>): Set<number> {
    const lines: Set<number> = new Set();
    const tokens = [
      ...sourceCode.ast.tokens,
      ...sourceCode.getAllComments(),
    ];
    for (const token of tokens) {
      const span = BlankLineLocator.tokenLines(token);
      if (span === null || span.endLine <= span.startLine) {
        continue;
      }
      for (let line = span.startLine + SequenceIndexes.next; line < span.endLine; line += SequenceIndexes.next) {
        lines.add(line);
      }
    }
    return lines;
  }

  /**
   * Extracts the line span of a token, if it has a location.
   *
   * @param token The token input.
   * @returns The resulting value.
   */
  private static tokenLines(token: Ro<LocatedToken>): LineSpan | null {
    const { loc } = token;
    if (typeof loc === 'undefined' || loc === null) {
      return null;
    }
    return { endLine: loc.end.line, startLine: loc.start.line };
  }
}
