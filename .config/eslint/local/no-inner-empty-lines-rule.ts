import type { Rule, SourceCode } from 'eslint';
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

interface LocatedToken {
  readonly loc?: {
    readonly end: { readonly line: number };
    readonly start: { readonly line: number };
  } | null | undefined;
}

/** Collects function body ranges and reports empty lines inside them. */
class InnerEmptyLineScanner {
  private readonly spans: LineSpan[] = [];

  /** Groups sorted blank line numbers into consecutive runs. */
  private static groupBlankLines(blankLines: readonly number[]): BlankGroup[] {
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

  /** Returns line numbers lying inside multiline tokens or comments. */
  private static multilineTokenLines(sourceCode: Ro<SourceCode>): Set<number> {
    const lines: Set<number> = new Set();
    const tokens = [
      ...sourceCode.ast.tokens,
      ...sourceCode.getAllComments(),
    ];
    for (const token of tokens) {
      const span = InnerEmptyLineScanner.tokenLines(token);
      if (span === null || span.endLine <= span.startLine) {
        continue;
      }
      for (let line = span.startLine + SequenceIndexes.next; line < span.endLine; line += SequenceIndexes.next) {
        lines.add(line);
      }
    }
    return lines;
  }

  /** Reports and removes one contiguous run of blank lines. */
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
      fix: (fixer: Ro<Rule.RuleFixer>): Rule.Fix => fixer.removeRange([startOffset, endOffset]),
      loc: {
        end: { column: SequenceIndexes.first, line: afterGroupLine },
        start: { column: SequenceIndexes.first, line: group.startLine },
      },
      messageId: 'unexpected',
    });
  }

  /** Extracts the line span of a token, if it has a location. */
  private static tokenLines(token: Ro<LocatedToken>): LineSpan | null {
    const { loc } = token;
    if (typeof loc === 'undefined' || loc === null) {
      return null;
    }
    return { endLine: loc.end.line, startLine: loc.start.line };
  }

  /** Records the body range of a function-like node. */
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

  /** Records a node when it is a supported function-like body. */
  public recordNode(node: Ro<Rule.Node>): void {
    if (
      node.type === 'ArrowFunctionExpression'
      || node.type === 'FunctionDeclaration'
      || node.type === 'FunctionExpression'
    ) {
      this.addFunction(node);
    }
  }

  /** Reports every run of empty lines inside a recorded function body. */
  public report(context: Ro<Rule.RuleContext>): void {
    const sourceCode: Ro<SourceCode> = context.sourceCode;
    const ignoredLines: ReadonlySet<number> = InnerEmptyLineScanner.multilineTokenLines(sourceCode);
    const blankLines: readonly number[] = this.functionBlankLines(sourceCode, ignoredLines);
    for (const group of InnerEmptyLineScanner.groupBlankLines(blankLines)) {
      InnerEmptyLineScanner.reportGroup(
        context,
        sourceCode,
        group,
      );
    }
  }

  /** Returns blank line numbers contained in a function body. */
  private functionBlankLines(
    sourceCode: Ro<SourceCode>,
    ignoredLines: ReadonlySet<number>,
  ): number[] {
    const blankLines: number[] = [];
    for (const [index, text] of sourceCode.lines.entries()) {
      const lineNumber: number = index + SequenceIndexes.next;
      if (text.trim() !== '' || ignoredLines.has(lineNumber)) {
        continue;
      }
      if (this.isInsideFunction(lineNumber)) {
        blankLines.push(lineNumber);
      }
    }
    return blankLines;
  }

  /** Checks whether a line is strictly inside any recorded function body. */
  private isInsideFunction(lineNumber: number): boolean {
    return this.spans.some(
      (span: Ro<LineSpan>): boolean => lineNumber > span.startLine && lineNumber < span.endLine,
    );
  }
}

/** Disallows empty lines inside function and method bodies. */
export const noInnerEmptyLinesRule: Rule.RuleModule = {
  /** Creates listeners that record function bodies and report inside them. */
  create(context: Ro<Rule.RuleContext>): Rule.RuleListener {
    const scanner = new InnerEmptyLineScanner();
    const entries: readonly (readonly [string, (node: Ro<Rule.Node>) => void])[] = [
      ['ArrowFunctionExpression', scanner.recordNode.bind(scanner)],
      ['FunctionDeclaration', scanner.recordNode.bind(scanner)],
      ['FunctionExpression', scanner.recordNode.bind(scanner)],
      ['Program:exit', scanner.report.bind(scanner, context)],
    ];
    return Object.fromEntries(entries);
  },

  meta: {
    docs: {
      description: 'Disallow empty lines inside function and method bodies.',
    },
    fixable: 'whitespace',
    messages: {
      unexpected: 'Unexpected empty line inside a function or method.',
    },
    schema: [],
    type: 'layout',
  },
};
