import { InnerEmptyLineScanner } from './inner-empty-line-scanner.js';
import type { Ro } from '../../../src/core/readonly/ro.js';
import type { Rule } from 'eslint';

/**
 * Disallows empty lines inside function and method bodies.
 */
export const noInnerEmptyLinesRule: Rule.RuleModule = {
  /**
   * Creates listeners that record function bodies and report inside them.
   *
   * @param context The context input.
   * @returns The resulting value.
   */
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
