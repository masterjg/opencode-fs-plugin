import type { AST, Rule } from 'eslint';
import type { Ro } from '../../../src/core/readonly/ro.js';

type NodeListener = (node: Ro<Rule.Node>) => void;

type ProgramCheck = (
  context: Ro<Rule.RuleContext>,
  program: Ro<AST.Program>,
) => void;

interface ProgramRuleOptions {
  readonly description: string;
  readonly fixable?: 'whitespace';
  readonly messages: Readonly<Record<string, string>>;
  readonly type: 'layout' | 'problem';
}

/**
 * Creates a rule that runs its check when traversal enters a program.
 *
 * @param options The options input.
 * @param check The check input.
 * @returns The resulting value.
 */
export const createProgramRule = (
  options: Ro<ProgramRuleOptions>,
  check: ProgramCheck,
): Rule.RuleModule => ({
  /**
   * Creates a listener that runs the program check.
   *
   * @param context The context input.
   * @returns The resulting value.
   */
  create(context: Ro<Rule.RuleContext>): Rule.RuleListener {
    /**
     * Handles the listener operation.
     *
     * @param node The node input.
     */
    const listener: NodeListener = (node: Ro<Rule.Node>): void => {
      if (node.type === 'Program') {
        check(context, node);
      }
    };
    const entries: readonly (readonly [string, NodeListener])[] = [
      ['Program', listener],
    ];
    return Object.fromEntries(entries);
  },

  meta: {
    docs: { description: options.description },
    ...typeof options.fixable === 'undefined' ? {} : { fixable: options.fixable },
    messages: options.messages,
    schema: [],
    type: options.type,
  },
});
