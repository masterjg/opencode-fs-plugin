import {
  directoryPolicyCaseTable as externalDirectoryPolicyCaseTable,
} from '@support/permissions/external/directory-policy-case-table.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';

type Effect = PermissionRule['effect'];
type RuleSpec = readonly [
effect: Effect,
resource: string,
action?: string,
];
type RootCase = readonly [
name: string,
rules: readonly RuleSpec[],
expected: readonly string[],
];

const ALLOW = 'allow';

const ASK = 'ask';

const DENY = 'deny';

const EXTERNAL = 'external_directory';

/**
 * Handles the effect of operation.
 *
 * @param value The value input.
 * @returns The resulting value.
 */
const effectOf = (value: string): Effect => {
  if (value === ALLOW) {
    return ALLOW;
  }
  if (value === ASK) {
    return ASK;
  }
  if (value === DENY) {
    return DENY;
  }
  throw new Error(`Unknown effect: ${value}`);
};

/**
 * Parses the rule.
 *
 * @param row The row input.
 * @returns The resulting value.
 */
const parseRule = (row: string): RuleSpec => {
  const [
    effect = '',
    resource = '',
    action = EXTERNAL,
  ] = row.split(':');
  return [
    effectOf(effect),
    resource,
    action,
  ];
};

/**
 * Parses the rules.
 *
 * @param value The value input.
 * @returns The resulting value.
 */
const parseRules = (value: string): readonly RuleSpec[] => {
  if (value === '') {
    return [];
  }
  return value.split(';').map((row: string): RuleSpec => parseRule(row));
};

/**
 * Parses the expected.
 *
 * @param value The value input.
 * @returns The resulting value.
 */
const parseExpected = (value: string): readonly string[] => {
  if (value === '') {
    return [];
  }
  return value.split(';');
};

/**
 * Parses the case.
 *
 * @param row The row input.
 * @returns The resulting value.
 */
const parseCase = (row: string): RootCase => {
  const [
    name = '',
    rules = '',
    expected = '',
  ] = row.split('|');
  return [
    name,
    parseRules(rules),
    parseExpected(expected),
  ];
};

/**
 * Shared external-directory policy root cases.
 */
export const directoryPolicyRootCases: readonly RootCase[] = externalDirectoryPolicyCaseTable.rows.map(
  (row: string): RootCase => parseCase(row),
);
