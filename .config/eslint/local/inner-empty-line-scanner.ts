import type { Rule, SourceCode } from 'eslint';
import { BlankLineLocator } from './blank-line-locator.js';
import type { Ro } from '../../../src/core/readonly/ro.js';
import { SequenceIndexes } from '../../../src/core/sequence-indexes.js';

type FunctionNode = Extract<
  Rule.Node,
  { readonly type: 'ArrowFunctionExpression' | 'FunctionDeclaration' | 'FunctionExpression' }
>;

interface LineSpan {
  readonly endLine: number;
  readonly startLine: number;
}

interface BlankGroup {
  readonly endLine: number;
  readonly startLine: number;
}

/**
 * Collects function body ranges and reports empty lines inside them.
 */
export class InnerEmptyLineScanner {
  private readonly spans: LineSpan[] = [];

  /**
   * Reports and removes one contiguous run of blank lines.
   *
   * @param context The context input.
   * @param sourceCode The source code input.
   * @param group The group input.
   */
  private static reportGroup(
    context: Ro<Rule.RuleContext>,
    sourceCode: Ro<SourceCode>,
    group: Ro<BlankGroup>,
  ): void {
    const afterGroupLine = group.endLine + SequenceIndexes.next;
    const startOffset = sourceCode.getIndexFromLoc({
      column: SequenceIndexes.first,
      line: group.startLine,
    });
    const endOffset = sourceCode.getIndexFromLoc({
      column: SequenceIndexes.first,
      line: afterGroupLine,
    });
    context.report({
      /**
       * Handles the fix operation.
       *
       * @param fixer The fixer input.
       * @returns The resulting value.
       */
      fix: (fixer: Ro<Rule.RuleFixer>): Rule.Fix => fixer.removeRange([startOffset, endOffset]),
      loc: {
        end: { column: SequenceIndexes.first, line: afterGroupLine },
        start: { column: SequenceIndexes.first, line: group.startLine },
      },
      messageId: 'unexpected',
    });
  }

  /**
   * Records the body range of a function-like node.
   *
   * @param node The node input.
   */
  public addFunction(node: Ro<FunctionNode>): void {
    const { body } = node;
    if (body.type !== 'BlockStatement') {
      return;
    }
    const startLine = body.loc?.start.line;
    const endLine = body.loc?.end.line;
    if (typeof startLine !== 'number' || typeof endLine !== 'number') {
      return;
    }
    this.spans.push({ endLine, startLine });
  }

  /**
   * Records a node when it is a supported function-like body.
   *
   * @param node The node input.
   */
  public recordNode(node: Ro<Rule.Node>): void {
    if (
      node.type === 'ArrowFunctionExpression'
      || node.type === 'FunctionDeclaration'
      || node.type === 'FunctionExpression'
    ) {
      this.addFunction(node);
    }
  }

  /**
   * Reports every run of empty lines inside a recorded function body.
   *
   * @param context The context input.
   */
  public report(context: Ro<Rule.RuleContext>): void {
    const sourceCode: Ro<SourceCode> = context.sourceCode;
    const ignoredLines: ReadonlySet<number> = BlankLineLocator.multilineTokenLines(sourceCode);
    const blankLines: readonly number[] = this.functionBlankLines(sourceCode, ignoredLines);
    for (const group of BlankLineLocator.groupBlankLines(blankLines)) {
      InnerEmptyLineScanner.reportGroup(
        context,
        sourceCode,
        group,
      );
    }
  }

  /**
   * Returns blank line numbers contained in a function body.
   *
   * @param sourceCode The source code input.
   * @param ignoredLines The ignored lines input.
   * @returns The resulting value.
   */
  private functionBlankLines(
    sourceCode: Ro<SourceCode>,
    ignoredLines: ReadonlySet<number>,
  ): number[] {
    const adjacentCommentLines = BlankLineLocator.adjacentCommentLines(sourceCode);
    const blankLines: number[] = [];
    for (const [index, text] of sourceCode.lines.entries()) {
      const lineNumber: number = index + SequenceIndexes.next;
      const isExcluded = text.trim() !== ''
        || ignoredLines.has(lineNumber)
        || adjacentCommentLines.has(lineNumber);
      if (!isExcluded && this.isInsideFunction(lineNumber)) {
        blankLines.push(lineNumber);
      }
    }
    return blankLines;
  }

  /**
   * Checks whether a line is strictly inside any recorded function body.
   *
   * @param lineNumber The line number input.
   * @returns The resulting value.
   */
  private isInsideFunction(lineNumber: number): boolean {
    return this.spans.some(
      (span: Ro<LineSpan>): boolean => lineNumber > span.startLine && lineNumber < span.endLine,
    );
  }
}
