import type { ProcagePolicyDocument } from './procage-policy-document.js';
import type { ProcageRuleAdding } from './procage-rule-adding.js';
import type { ProcageRulesAdding } from './procage-rules-adding.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Adds a list of targets as access rules through one rule writer. */
export class AddRules implements ProcageRulesAdding {
  private readonly rule: Ro<ProcageRuleAdding>;

  public constructor(rule: Ro<ProcageRuleAdding>) {
    this.rule = rule;
  }

  public add(doc: Ro<ProcagePolicyDocument>, access: string, targets: readonly string[]): void {
    for (const target of targets) {
      this.rule.add(
        doc,
        access,
        target,
      );
    }
  }
}
