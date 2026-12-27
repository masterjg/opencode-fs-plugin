import type { PolicyDocument } from './policy-document.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RuleAdder } from './rule-adder.js';
import type { RulesAdder } from './rules-adder.js';

/** Adds a list of targets as access rules through one rule writer. */
export class AddRules implements RulesAdder {
  private readonly rule: Ro<RuleAdder>;

  public constructor(rule: Ro<RuleAdder>) {
    this.rule = rule;
  }

  public add(doc: Ro<PolicyDocument>, access: string, targets: readonly string[]): void {
    for (const target of targets) {
      this.rule.add(
        doc,
        access,
        target,
      );
    }
  }
}
