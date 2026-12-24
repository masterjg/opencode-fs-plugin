import type { Linter } from 'eslint';

/** One validated ESLint rule row. */
type RuleRow = readonly [string, Linter.RuleEntry];

/** Rule rows loaded into the project ESLint configuration. */
export type RuleList = readonly RuleRow[];

/** Checks whether one value is a rule row tuple. */
const isRuleRow = function isRuleRow(entry: unknown): entry is RuleRow {
  if (!Array.isArray(entry)) {
    return false;
  }
  const member: unknown = entry.values().next().value;
  return typeof member === 'string';
};

/** Decodes an embedded base64 JSON rule list. */
export const decodeRuleList = function decodeRuleList(text: string): RuleList {
  const data: unknown = JSON.parse(Buffer.from(text, 'base64').toString('utf8'));
  if (!Array.isArray(data)) {
    throw new TypeError('invalid ESLint rule list');
  }
  const rows: unknown[] = data;
  return rows.filter(isRuleRow);
};
