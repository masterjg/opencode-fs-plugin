import type {
  AST,
  Rule,
  SourceCode,
} from 'eslint';
import { createProgramRule } from './create-program-rule.js';
import type { Ro } from '../../../src/core/readonly/ro.js';
import { SequenceIndexes } from '../../../src/core/sequence-indexes.js';

const COLUMN_START = SequenceIndexes.first;

const LINE_NUMBER_OFFSET = SequenceIndexes.next;

const NEWLINE = '\n';

type ProgramBody = AST.Program['body'][number];

/**
 * Checks whether a top-level statement declares constants.
 *
 * @param statement The statement input.
 * @returns The resulting value.
 */
const isConstStatement = (statement: Ro<ProgramBody>): boolean => {
  if (statement.type === 'VariableDeclaration') {
    return statement.kind === 'const';
  }
  if (statement.type !== 'ExportNamedDeclaration') {
    return false;
  }
  const { declaration } = statement;
  return declaration?.type === 'VariableDeclaration' && declaration.kind === 'const';
};

/**
 * Checks whether a blank line separates two top-level statements.
 *
 * @param sourceCode The source code input.
 * @param previous The previous input.
 * @param current The current input.
 * @returns The resulting value.
 */
const hasBlankLineBetween = (
  sourceCode: Ro<SourceCode>,
  previous: Ro<ProgramBody>,
  current: Ro<ProgramBody>,
): boolean => {
  const endLine = previous.loc?.end.line;
  const startLine = current.loc?.start.line;
  if (typeof endLine !== 'number' || typeof startLine !== 'number') {
    return true;
  }
  return sourceCode.lines
    .slice(endLine, startLine - LINE_NUMBER_OFFSET)
    .some((line: string): boolean => line.trim() === '');
};

/**
 * Reports and inserts a blank line before a top-level const statement.
 *
 * @param context The context input.
 * @param sourceCode The source code input.
 * @param statement The statement input.
 */
const reportMissingBlank = (
  context: Ro<Rule.RuleContext>,
  sourceCode: Ro<SourceCode>,
  statement: Ro<ProgramBody>,
): void => {
  const startLine = statement.loc?.start.line;
  if (typeof startLine !== 'number') {
    return;
  }
  const insertionIndex = sourceCode.getIndexFromLoc({
    column: COLUMN_START,
    line: startLine,
  });
  context.report({
    /**
     * Handles the fix operation.
     *
     * @param fixer The fixer input.
     * @returns The resulting value.
     */
    fix: (fixer: Ro<Rule.RuleFixer>): Rule.Fix => fixer.insertTextBeforeRange(
      [insertionIndex, insertionIndex],
      NEWLINE,
    ),
    loc: {
      end: { column: COLUMN_START, line: startLine },
      start: { column: COLUMN_START, line: startLine },
    },
    messageId: 'expected',
  });
};

/**
 * Enforces blank lines between adjacent top-level const statements.
 *
 * @param context The context input.
 * @param program The program input.
 */
const checkProgram = (
  context: Ro<Rule.RuleContext>,
  program: Ro<AST.Program>,
): void => {
  let previous: Ro<ProgramBody> | undefined;
  for (const statement of program.body) {
    if (
      typeof previous !== 'undefined'
      && isConstStatement(previous)
      && isConstStatement(statement)
      && !hasBlankLineBetween(
        context.sourceCode,
        previous,
        statement,
      )
    ) {
      reportMissingBlank(
        context,
        context.sourceCode,
        statement,
      );
    }
    previous = statement;
  }
};

/**
 * Requires one empty line between adjacent top-level const statements.
 */
export const topLevelConstSpacingRule: Rule.RuleModule = createProgramRule(
  {
    description: 'Require an empty line between adjacent top-level const statements.',
    fixable: 'whitespace',
    messages: {
      expected: 'Expected one empty line between top-level const statements.',
    },
    type: 'layout',
  },
  checkProgram,
);
