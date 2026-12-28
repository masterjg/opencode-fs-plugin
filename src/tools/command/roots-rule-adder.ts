import type { ProcagePolicyDocument } from './procage-policy-document.js';
import type { ProcagePolicyRootsAdding } from './procage-policy-roots-adding.js';
import type { ProcageRulesAdding } from './procage-rules-adding.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Base for root policy adders backed by a shared rule adder. */
export abstract class RootsRuleAdder implements ProcagePolicyRootsAdding {
  protected readonly rules: Ro<ProcageRulesAdding>;

  public constructor(rules: Ro<ProcageRulesAdding>) {
    this.rules = rules;
  }

  public abstract add(doc: Ro<ProcagePolicyDocument>, roots: readonly string[]): void;
}
